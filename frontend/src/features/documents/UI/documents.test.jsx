import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import authReducer, { sessionCleared, sessionReceived } from '../../auth/State/auth.slice.js';
import documentsReducer from '../State/documents.slice.js';
import { documentsApi } from '../Hooks/client.js';
import { DocumentsPanel } from './components/DocumentsPanel.jsx';

vi.mock('../Hooks/client.js', () => ({
  documentsApi: { list: vi.fn(), upload: vi.fn(), remove: vi.fn() },
}));

const story = { id: 'd1', name: 'story.pdf', size: 31612, pageCount: 4, chunkCount: 4, createdAt: '2026-11-30T00:00:00Z' };

function setup() {
  const store = configureStore({ reducer: { auth: authReducer, documents: documentsReducer } });
  store.dispatch(sessionReceived({ accessToken: 't', user: { id: 'u1', name: 'Alex', email: 'a@b.co' } }));
  render(<Provider store={store}><DocumentsPanel /></Provider>);
  return { user: userEvent.setup({ applyAccept: false }), store };
}

const fileInput = () => screen.getByLabelText('Upload a PDF document');

beforeEach(() => {
  documentsApi.list.mockResolvedValue([story]);
});

describe('documents panel', () => {
  it('lists uploaded documents with page count and size', async () => {
    setup();
    const list = await screen.findByRole('list', { name: 'Uploaded documents' });
    expect(within(list).getByText('story.pdf')).toBeVisible();
    expect(within(list).getByText('4 pages · 31 KB')).toBeVisible();
  });

  it('uploads a PDF, shows progress, and adds it to the top of the list', async () => {
    const { user } = setup();
    await screen.findByText('story.pdf');
    let finish;
    documentsApi.upload.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const file = new File(['%PDF-1.4'], 'notes.pdf', { type: 'application/pdf' });

    await user.upload(fileInput(), file);
    expect(screen.getByRole('status')).toHaveTextContent('Reading notes.pdf...');
    expect(screen.getByRole('button', { name: /Upload PDF/ })).toBeDisabled();

    await act(async () => finish({ ...story, id: 'd2', name: 'notes.pdf', pageCount: 1, size: 900 }));
    const names = within(screen.getByRole('list', { name: 'Uploaded documents' })).getAllByText(/\.pdf$/).map((el) => el.textContent);
    expect(names).toEqual(['notes.pdf', 'story.pdf']);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('rejects non-PDF files in the browser and shows server upload errors', async () => {
    const { user } = setup();
    await screen.findByText('story.pdf');
    await user.upload(fileInput(), new File(['hello'], 'notes.txt', { type: 'text/plain' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Only PDF files are supported.');
    expect(documentsApi.upload).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('alert')).toBeNull();

    const { ConversationApiError } = await import('../../conversation/API/conversation.api.js');
    documentsApi.upload.mockRejectedValue(new ConversationApiError('No text was found in this PDF.', 422));
    await user.upload(fileInput(), new File(['%PDF'], 'scan.pdf', { type: 'application/pdf' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No text was found in this PDF.');
  });

  it('deletes a document and clears the list on sign out', async () => {
    const { user, store } = setup();
    await screen.findByText('story.pdf');
    documentsApi.remove.mockResolvedValue();
    await user.click(screen.getByRole('button', { name: 'Delete story.pdf' }));
    expect(documentsApi.remove).toHaveBeenCalledWith('d1');
    expect(await screen.findByText(/Upload a PDF, then ask/)).toBeVisible();

    act(() => { store.dispatch(sessionCleared()); });
    expect(store.getState().documents.items).toEqual([]);
  });
});
