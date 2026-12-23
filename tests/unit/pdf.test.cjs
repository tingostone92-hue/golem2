'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { extract } = require('../../src/main/knowledge/pdf-text.cjs');
function pdf(text) {
  const page = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`, parts = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', `<< /Length ${page.length} >>\nstream\n${page}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n'; const at = parts.map((p, i) => { const n = out.length; out += `${i + 1} 0 obj\n${p}\nendobj\n`; return n; }), start = out.length;
  return Buffer.from(`${out}xref\n0 6\n0000000000 65535 f \n${at.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('')}trailer << /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`);
}
test('extracts text from a PDF', async () => { assert.match(await extract(pdf('A readable paragraph')), /A readable paragraph/); });
