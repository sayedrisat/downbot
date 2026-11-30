import { store } from '../../../app/store.js';
import { authApi } from '../../auth/Hooks/session.js';
import { sessionCleared } from '../../auth/State/auth.slice.js';
import { createDocumentsApi } from '../API/documents.api.js';

export const documentsApi = createDocumentsApi({
  getAccessToken: () => store.getState().auth.accessToken,
  refresh: () => authApi.refresh(),
  onExpired: (message) => store.dispatch(sessionCleared(message)),
});
