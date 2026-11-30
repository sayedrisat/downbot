import mongoose from 'mongoose';

/** An uploaded PDF. Its text lives in DocumentChunk records. */
export const documentSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200
  },
  size: { type: Number, required: true },
  pageCount: { type: Number, required: true },
  chunkCount: { type: Number, required: true },
  // Vectors from different embedding models cannot be compared, so record which one was used.
  embeddingModel: { type: String, required: true },
}, { timestamps: { createdAt: 'createdAt', updatedAt: false } });

// Supports listing a user's documents, newest first.
documentSchema.index({ user: 1, createdAt: -1 });

export const DocumentModel = mongoose.model('Document', documentSchema);
