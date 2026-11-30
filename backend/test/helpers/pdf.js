/**
 * Builds a small, valid PDF with one line of text per page, for upload tests.
 * @param {string[]} pages Text for each page (ASCII, no parentheses or backslashes).
 * @returns {Buffer}
 */
export function makePdf(pages) {
  const objects = [];
  const pageIds = pages.map((_, index) => 4 + index * 2);
  objects[ 1 ] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[ 2 ] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`;
  objects[ 3 ] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  pages.forEach((text, index) => {
    const pageId = pageIds[ index ];
    const stream = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`;
    objects[ pageId ] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${pageId + 1} 0 R >>`;
    objects[ pageId + 1 ] = `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`;
  });

  let body = '%PDF-1.4\n';
  const offsets = [];
  for (let id = 1; id < objects.length; id += 1) {
    offsets[ id ] = Buffer.byteLength(body);
    body += `${id} 0 obj\n${objects[ id ]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(body);
  body += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id += 1) body += `${String(offsets[ id ]).padStart(10, '0')} 00000 n \n`;
  body += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}

/**
 * Deterministic bag-of-words embedder: texts sharing words get similar vectors.
 * @type {import('../../src/services/rag/embedding.service.js').Embedder}
 */
export const fakeEmbedder = {
  id: 'test:bag-of-words',
  async embedDocuments(texts) {
    return texts.map(embedText);
  },
  async embedQuery(text) {
    return embedText(text);
  },
};

function embedText(text) {
  const vector = new Array(64).fill(0);
  for (const word of text.toLowerCase().match(/[a-z]+/g) ?? []) {
    let hash = 0;
    for (const char of word) hash = (hash * 31 + char.charCodeAt(0)) % 64;
    vector[ hash ] += 1;
  }
  return vector;
}
