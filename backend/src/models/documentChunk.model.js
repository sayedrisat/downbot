import mongoose from 'mongoose';

/** One searchable piece of a document's text and its embedding vector. */
export const documentChunkSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  document: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Document',
    required: true
  },
  index: { type: Number, required: true },
  page: { type: Number, required: true },
  content: { type: String, required: true },
  embedding: { type: [ Number ], required: true },
  embeddingModel: { type: String, required: true },
});

// Search only ever scans one user's chunks made with the current embedding model.
documentChunkSchema.index({ user: 1, embeddingModel: 1 });
documentChunkSchema.index({ document: 1, index: 1 });

export const DocumentChunkModel = mongoose.model('DocumentChunk', documentChunkSchema);
