// utils/pdf.js
// Minimal, dependency-free PDF 1.4 writer.
//
// There is no PDF library in this project's dependencies, so this emits a
// structurally valid PDF by hand: a catalog, a page tree, a Helvetica font and
// one content stream per page of text, then a byte-accurate xref + trailer.
//
// Scope is intentionally narrow — single font family (Helvetica, WinAnsi),
// left-aligned single-column text with automatic page breaks. That is all a
// khata statement needs. Keep it that way; do not grow this into a layout
// engine.

const MAX_Y = 792; // US Letter height in points
const MARGIN_TOP = 60;
const MARGIN_BOTTOM = 60;
const MARGIN_LEFT = 60;
const LINE_HEIGHT = 16;

// WinAnsi is a superset of Latin-1. Anything that cannot be encoded is replaced
// with "?" rather than emitted, because an unmappable byte in a text object
// renders as a private-use glyph or breaks strict parsers.
function winAnsiBytes(str) {
  const out = [];
  for (const ch of String(str)) {
    let code = ch.codePointAt(0);
    if (code > 0xff) {
      // Try to narrow to the Latin-1 complement set that WinAnsi also carries.
      code = code <= 0x2ff ? 0x3f : 0x3f;
    }
    out.push(code);
  }
  return Buffer.from(out);
}

// Escape the metacharacters of a PDF literal string: ( ) and backslash.
function escapePdfText(str) {
  return String(str).replace(/([\\()])/g, "\\$1");
}

// Split logical lines into per-page chunks that fit between the margins.
function paginate(lines, perPage) {
  const pages = [];
  let current = [];
  for (const line of lines) {
    current.push(line);
    if (current.length >= perPage) {
      pages.push(current);
      current = [];
    }
  }
  if (current.length > 0) pages.push(current);
  return pages.length ? pages : [[]];
}

/**
 * Build a PDF from an array of text lines (one string per output line).
 * Returns a Buffer.
 *
 * @param {Array<string>} lines
 * @returns {Buffer}
 */
function generatePdf(lines) {
  const perPage = Math.max(1, Math.floor((MAX_Y - MARGIN_TOP - MARGIN_BOTTOM) / LINE_HEIGHT));
  const pages = paginate(lines, perPage);

  // Assemble objects; record each one's 1-based object number and body.
  // 1 = Catalog, 2 = Pages, then per page: Page + Contents, last = Font.
  const pageObjNums = [];
  for (let i = 0; i < pages.length; i++) pageObjNums.push(3 + i * 2);
  const fontObjNum = 3 + pages.length * 2;

  const objects = [];
  objects.push({ num: 1, body: "<< /Type /Catalog /Pages 2 0 R >>" });
  const kids = pageObjNums.map((n) => `${n} 0 R`).join(" ");
  objects.push({
    num: 2,
    body: `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`,
  });

  for (let i = 0; i < pages.length; i++) {
    const pageNum = pageObjNums[i];
    const contentNum = pageNum + 1;
    objects.push({
      num: pageNum,
      body:
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] ` +
        `/Resources << /Font << /F1 ${fontObjNum} 0 R >> >> /Contents ${contentNum} 0 R >>`,
    });

    const ops = [];
    let y = MAX_Y - MARGIN_TOP;
    for (const line of pages[i]) {
      const text = escapePdfText(line);
      ops.push(`BT /F1 10 Tf ${MARGIN_LEFT} ${y} Td (${text}) Tj ET`);
      y -= LINE_HEIGHT;
    }
    const content = Buffer.from(ops.join("\n"), "binary");
    objects.push({
      num: contentNum,
      body: `<< /Length ${content.length} >>\nstream\n`,
      raw: content,
      bodyEnd: "\nendstream",
    });
  }

  objects.push({
    num: fontObjNum,
    body:
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  });

  // Serialise with exact byte offsets for the xref table.
  let out = Buffer.from("%PDF-1.4\n", "binary");
  const offsets = {};
  for (const obj of objects) {
    offsets[obj.num] = out.length;
    out = Buffer.concat([
      out,
      Buffer.from(`${obj.num} 0 obj\n${obj.body}`, "binary"),
      obj.raw || Buffer.alloc(0),
      Buffer.from(`${obj.bodyEnd || ""}\nendobj\n`, "binary"),
    ]);
  }

  const xrefOffset = out.length;
  const count = fontObjNum + 1;
  let xref = `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (let n = 1; n < count; n++) {
    xref += `${String(offsets[n]).padStart(10, "0")} 00000 n \n`;
  }
  xref +=
    `trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  out = Buffer.concat([out, Buffer.from(xref, "binary")]);
  return out;
}

module.exports = { generatePdf, escapePdfText, winAnsiBytes };