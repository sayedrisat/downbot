import { useCallback, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { documentsApi } from './client.js';
import { MAX_UPLOAD_BYTES } from '../API/documents.api.js';
import { getConversationError } from '../../conversation/API/conversation.api.js';
import {
  deleteFailed, deleteStarted, deleteSucceeded, documentsFailed, documentsLoaded, documentsRequested,
  selectDocumentsStatus, uploadFailed, uploadStarted, uploadSucceeded,
} from '../State/documents.slice.js';

const currentUserId = (getState) => getState().auth.user?.id ?? null;

export const loadDocuments = () => async (dispatch, getState) => {
  const userId = currentUserId(getState);
  dispatch(documentsRequested());
  try {
    const documents = await documentsApi.list();
    if (currentUserId(getState) === userId) dispatch(documentsLoaded(documents));
  } catch (error) {
    if (currentUserId(getState) === userId) dispatch(documentsFailed(getConversationError(error)));
  }
};

/** Checks the file in the browser first so obvious mistakes fail instantly. */
export function validatePdf(file) {
  if (!file) return 'Choose a PDF file to upload.';
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdf) return 'Only PDF files are supported.';
  if (file.size > MAX_UPLOAD_BYTES) return 'The file is larger than 10 MB.';
  return null;
}

export const uploadDocument = (file) => async (dispatch, getState) => {
  const problem = validatePdf(file);
  if (problem) {
    dispatch(uploadFailed(problem));
    return false;
  }
  if (getState().documents.uploading) return false;
  const userId = currentUserId(getState);
  dispatch(uploadStarted(file.name));
  try {
    const document = await documentsApi.upload(file);
    if (currentUserId(getState) === userId) dispatch(uploadSucceeded(document));
    return true;
  } catch (error) {
    if (currentUserId(getState) === userId) dispatch(uploadFailed(getConversationError(error)));
    return false;
  }
};

export const deleteDocument = (id) => async (dispatch) => {
  dispatch(deleteStarted(id));
  try {
    await documentsApi.remove(id);
    dispatch(deleteSucceeded(id));
  } catch (error) {
    dispatch(deleteFailed({ id, error: getConversationError(error) }));
  }
};

/** Loads the document list once per session and exposes a retry. */
export function useDocumentsLoader() {
  const dispatch = useDispatch();
  const status = useSelector(selectDocumentsStatus);
  useEffect(() => {
    if (status === 'idle') dispatch(loadDocuments());
  }, [dispatch, status]);
  const retry = useCallback(() => dispatch(loadDocuments()), [dispatch]);
  return { status, retry };
}
