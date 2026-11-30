import { createSlice } from '@reduxjs/toolkit';
import { sessionCleared } from '../../auth/State/auth.slice.js';

const initialState = {
  items: [],
  // 'idle' | 'loading' | 'ready' | 'error'
  status: 'idle',
  error: null,
  // Name of the file being uploaded, or null.
  uploading: null,
  uploadError: null,
  deleting: {},
};

const documentsSlice = createSlice({
  name: 'documents',
  initialState,
  reducers: {
    documentsRequested(state) {
      state.status = 'loading';
      state.error = null;
    },
    documentsLoaded(state, { payload }) {
      state.items = payload;
      state.status = 'ready';
    },
    documentsFailed(state, { payload }) {
      state.status = 'error';
      state.error = payload;
    },
    uploadStarted(state, { payload }) {
      state.uploading = payload;
      state.uploadError = null;
    },
    uploadSucceeded(state, { payload }) {
      state.uploading = null;
      state.items = [payload, ...state.items.filter((item) => item.id !== payload.id)];
    },
    uploadFailed(state, { payload }) {
      state.uploading = null;
      state.uploadError = payload;
    },
    uploadErrorDismissed(state) {
      state.uploadError = null;
    },
    deleteStarted(state, { payload }) {
      state.deleting[payload] = true;
      state.uploadError = null;
    },
    deleteSucceeded(state, { payload }) {
      delete state.deleting[payload];
      state.items = state.items.filter((item) => item.id !== payload);
    },
    deleteFailed(state, { payload: { id, error } }) {
      delete state.deleting[id];
      state.uploadError = error;
    },
  },
  extraReducers: (builder) => {
    // Never leak one account's documents into the next session.
    builder.addCase(sessionCleared, () => initialState);
  },
});

export const {
  documentsRequested, documentsLoaded, documentsFailed, uploadStarted, uploadSucceeded, uploadFailed,
  uploadErrorDismissed, deleteStarted, deleteSucceeded, deleteFailed,
} = documentsSlice.actions;
export default documentsSlice.reducer;

export const selectDocuments = (state) => state.documents.items;
export const selectDocumentsStatus = (state) => state.documents.status;
export const selectDocumentsError = (state) => state.documents.error;
export const selectUploading = (state) => state.documents.uploading;
export const selectUploadError = (state) => state.documents.uploadError;
export const selectIsDeleting = (id) => (state) => Boolean(state.documents.deleting[id]);
