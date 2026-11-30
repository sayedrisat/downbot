import { Router } from 'express';
import multer from 'multer';
import { rateLimit } from 'express-rate-limit';
import { param } from 'express-validator';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { AppError } from '../utils/AppError.js';
import { deleteDocument, listDocuments, uploadDocument } from '../controller/document.controller.js';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  // Browsers send UTF-8 file names; the latin1 default would garble non-English names.
  defParamCharset: 'utf8',
  fileFilter: (_req, file, callback) => {
    if (file.mimetype === 'application/pdf') return callback(null, true);
    return callback(new AppError(415, 'Only PDF files are supported.', [ { field: 'file', message: 'Upload a PDF file' } ]));
  },
});

// Embedding a document is expensive, so limit uploads per account.
const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => req.user.id,
  handler: (_req, _res, next) => next(new AppError(429, 'Too many uploads. Try again in an hour.')),
});

const documentIdValidator = [ param('documentId').isMongoId().withMessage('Document must be a valid id') ];

const router = Router();

router.post('/', requireAuth, uploadLimiter, upload.single('file'), asyncHandler(uploadDocument));
router.get('/', requireAuth, asyncHandler(listDocuments));
router.delete('/:documentId', requireAuth, documentIdValidator, validate, asyncHandler(deleteDocument));

export default router;
