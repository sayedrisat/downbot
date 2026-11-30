import { memo, useMemo, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { FileText, RotateCw, Trash2, Upload, X } from 'lucide-react';
import { Spinner } from '../../../auth/UI/components/Feedback.jsx';
import { deleteDocument, uploadDocument, useDocumentsLoader } from '../../Hooks/useDocuments.js';
import {
  selectDocuments, selectDocumentsError, selectIsDeleting, selectUploadError, selectUploading, uploadErrorDismissed,
} from '../../State/documents.slice.js';

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const DocumentItem = memo(function DocumentItem({ id, name, size, pageCount }) {
  const dispatch = useDispatch();
  const deleting = useSelector(useMemo(() => selectIsDeleting(id), [id]));
  return (
    <li className="group flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm text-ink hover:bg-sage/60">
      <FileText size={15} className="shrink-0 opacity-70" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block truncate" title={name}>{name}</span>
        <span className="block text-[11px] text-muted">{pageCount} {pageCount === 1 ? 'page' : 'pages'} · {formatSize(size)}</span>
      </span>
      <button type="button" onClick={() => dispatch(deleteDocument(id))} disabled={deleting}
        aria-label={`Delete ${name}`} title="Delete"
        className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-sage hover:text-error disabled:opacity-60">
        {deleting ? <Spinner className="size-4" /> : <Trash2 size={15} />}
      </button>
    </li>
  );
});

export const DocumentsPanel = memo(function DocumentsPanel() {
  const dispatch = useDispatch();
  const input = useRef(null);
  const documents = useSelector(selectDocuments);
  const loadError = useSelector(selectDocumentsError);
  const uploading = useSelector(selectUploading);
  const uploadError = useSelector(selectUploadError);
  const { status, retry } = useDocumentsLoader();

  function handleFile(event) {
    const [file] = event.target.files;
    event.target.value = '';
    if (file) dispatch(uploadDocument(file));
  }

  return (
    <section aria-labelledby="documents-heading" className="border-t border-line px-3 pt-3 pb-2">
      <div className="flex items-center justify-between pr-1 pl-3">
        <h2 id="documents-heading" className="eyebrow">Documents</h2>
        <button type="button" onClick={() => input.current?.click()} disabled={Boolean(uploading)}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-forest transition-colors hover:bg-sage disabled:opacity-60">
          <Upload size={14} aria-hidden="true" /> Upload PDF
        </button>
        <input ref={input} type="file" accept="application/pdf,.pdf" onChange={handleFile} className="sr-only" tabIndex={-1} aria-label="Upload a PDF document" />
      </div>

      {uploading && (
        <p role="status" className="mt-2 flex items-center gap-2 px-3 text-xs leading-5 text-muted">
          <Spinner className="size-4 shrink-0" /> <span className="truncate">Reading {uploading}...</span>
        </p>
      )}
      {uploadError && (
        <div role="alert" className="mx-1 mt-2 flex items-start gap-2 rounded-lg border border-error-line bg-error-soft p-2.5 text-xs leading-5 text-error">
          <p className="flex-1">{uploadError}</p>
          <button type="button" onClick={() => dispatch(uploadErrorDismissed())} aria-label="Dismiss" className="shrink-0 rounded p-0.5 hover:bg-error-line/40">
            <X size={13} />
          </button>
        </div>
      )}

      <div className="mt-1 max-h-48 overflow-y-auto">
        {status === 'loading' && documents.length === 0 && (
          <p role="status" className="flex items-center gap-2 px-3 py-2 text-xs text-muted"><Spinner className="size-4" /> Loading documents...</p>
        )}
        {status === 'error' && (
          <div role="alert" className="px-3 py-2 text-xs leading-5 text-error">
            <p>{loadError}</p>
            <button type="button" onClick={retry} className="mt-1 inline-flex items-center gap-1.5 font-semibold underline-offset-4 hover:underline">
              <RotateCw size={12} /> Try again
            </button>
          </div>
        )}
        {status === 'ready' && documents.length === 0 && !uploading && (
          <p className="px-3 py-2 text-xs leading-5 text-muted">Upload a PDF, then ask Downbot questions about it.</p>
        )}
        {documents.length > 0 && (
          <ul className="space-y-0.5" aria-label="Uploaded documents">
            {documents.map((document) => <DocumentItem key={document.id} {...document} />)}
          </ul>
        )}
      </div>
    </section>
  );
});
