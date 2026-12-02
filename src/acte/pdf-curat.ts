// A PDF a client sent, made inert before a firm keeps it (security audit 2026-10-25, B6): a request link is meant to
// be shared, so anyone holding one can send a PDF that runs JavaScript, launches a program or carries files when a
// clerk opens it in their own reader. The desk's viewer draws pages only; a download, the ZIP and the single PDF are
// opened elsewhere. What acts is taken out: the document's opening and page actions, its named scripts and attached
// files, its form, and every annotation (links and widgets are where actions sit). Pages, pictures and text stay.
import { PDFDocument, PDFName } from "pdf-lib";

/**
 * What in a PDF's bytes can act, or hide where a plain read of the bytes doesn't see it (object streams, names in hex).
 * Bookmarks and named destinations too: a bookmark can open a web address, and one whose only action was that passed
 * through untouched (attack test 2026-10-29, L2). The rebuild leaves them all behind.
 */
const ACTIVE = /\/(JavaScript|JS|OpenAction|AA|Launch|EmbeddedFiles?|RichMedia|XFA|SubmitForm|ImportData|GoToR|GoToE|ObjStm|AcroForm|Annots|URI|Outlines|Dests|Names)\b|\/[A-Za-z]*#[0-9A-Fa-f]{2}/;

/** A PDF that pdf-lib can't read and nothing could draw: it is not handed out as it came (second round, C2). */
export class PdfNecitit extends Error {}

/**
 * An encrypted PDF: a password to open it, or the common kind that opens with none but restricts copying. Its page
 * streams stay encrypted when pdf-lib copies them into a new file, which came out with blank pages and replaced the
 * original (desk bug hunt 2026-12-02, 1). The trailer's key, or the same key hidden in hex (pdf-lib reads it too).
 */
const CRIPTAT = /\/Encrypt(?![A-Za-z])/;

class Criptat extends Error {}

/**
 * A PDF pdf.js opens only with its password (a statement protected with its holder's number, say) and that can't go out
 * as it came: the desk asks the clerk for the password and draws the pages with it (attack round 31, M2).
 */
export class PdfParola extends PdfNecitit {}

/** A page drawn as a picture, for a PDF pdf-lib can't read. */
export interface PozaPagina { jpeg: Uint8Array; w: number; h: number }

/**
 * Pages drawn as pictures. `total`, the PDF's page count, says whether the drawing stopped short: pictures of only the
 * first pages are never handed out as the paper (attack round 31, M1: 60 pages came out as 40, and a marked copy's
 * page check then passed).
 */
export type PozePdf = (b: Uint8Array) => Promise<PozaPagina[] & { total?: number }>;

/** Readers find a PDF's header within its first 1024 bytes; bytes without one are not a PDF (attack round 31, L5). */
const ePdf = (b: Uint8Array) => new TextDecoder("latin1").decode(b.subarray(0, 1024)).includes("%PDF-");

/**
 * The PDF without what acts; the same bytes when nothing in it can act (a safe copy's proof still checks). One that can
 * act is rebuilt: its pages copied into a new document, without their annotations and actions, so nothing the old
 * document carried around them (bookmarks with actions, named scripts, attached files, its form) comes along (security
 * audit 2026-10-25, second round, C2: bookmarks kept their JavaScript). One pdf-lib can't read is drawn as pictures by
 * `poze` when given; without it, or when that fails too, PdfNecitit is thrown.
 */
export async function curatPdf(b: Uint8Array, poze?: PozePdf): Promise<Uint8Array> {
  // Not a PDF (a page of HTML, a program, renamed): never handed out as one.
  if (!ePdf(b)) throw new PdfNecitit("Not a PDF.");
  const text = new TextDecoder("latin1").decode(b);
  // An encrypted file's pages are never copied: pictures by `poze` when it opens the file, else the original.
  if (CRIPTAT.test(text)) return await criptat(b, text, poze);
  if (!ACTIVE.test(text)) return b;
  let curat: Uint8Array;
  try {
    // Past MAX_PAGINI the rebuild is not tried: it ran on the desk's main thread for 45 s on 20,000 empty pages
    // (attack test 2026-10-29, H2). Counted in the bytes first, then by pdf-lib for pages kept in object streams.
    if ((text.match(/\/Type\s*\/Page(?![a-zA-Z])/g)?.length ?? 0) > MAX_PAGINI) throw new PdfNecitit("Too many pages.");
    curat = await refac(b);
  } catch (e) {
    if (e instanceof Criptat) return await criptat(b, text, poze);
    // pdf-lib reads some broken files without a word and fails only on their pages: either way, pictures or nothing.
    return await caPoze(b, poze);
  }
  return curat;
}

/** The most pages a PDF that must be rebuilt may have; one with more is drawn as pictures of its first pages, or refused. */
export const MAX_PAGINI = 300;

async function refac(b: Uint8Array): Promise<Uint8Array> {
  const sursa = await PDFDocument.load(b, { ignoreEncryption: true, updateMetadata: false });
  if (sursa.isEncrypted) throw new Criptat("Encrypted.");
  if (sursa.getPageCount() > MAX_PAGINI) throw new PdfNecitit("Too many pages.");
  const doc = await PDFDocument.create({ updateMetadata: false });
  // Taken off the pages before they are copied, so nothing they pointed at is copied into the new file.
  for (const p of sursa.getPages()) for (const k of ["Annots", "AA"]) p.node.delete(PDFName.of(k));
  for (const p of await doc.copyPages(sursa, sursa.getPageIndices())) doc.addPage(p);
  if (!doc.getPageCount()) throw new PdfNecitit("No pages.");
  return await doc.save({ useObjectStreams: false });
}

/**
 * An encrypted PDF: drawn as pictures when `poze` opens it (pdf.js opens one with no password to open it). Otherwise
 * the original as it came when nothing in it can act, and PdfNecitit when something can (the callers keep the original
 * sealed in the vault, as for any PDF that can't be cleaned). Never a rebuilt copy of its still-encrypted pages.
 */
async function criptat(b: Uint8Array, text: string, poze?: PozePdf): Promise<Uint8Array> {
  let pagini: PozaPagina[];
  try {
    pagini = await desenez(b, poze);
  } catch (e) {
    // Too long to draw whole, or locked with a password: the original when nothing in it acts, which keeps every page.
    if (ACTIVE.test(text)) throw e;
    return b;
  }
  if (pagini.length) return await inPoze(pagini);
  if (!ACTIVE.test(text)) return b;
  throw new PdfNecitit("This PDF is encrypted.");
}

async function caPoze(b: Uint8Array, poze?: PozePdf): Promise<Uint8Array> {
  const pagini = await desenez(b, poze);
  if (!pagini.length) throw new PdfNecitit("This PDF can't be read.");
  return await inPoze(pagini);
}

/**
 * Pages by `poze`, none when it fails. PdfParola when pdf.js asked for a password (a wrong one too); PdfNecitit when
 * the drawing stopped short of the PDF's pages.
 */
async function desenez(b: Uint8Array, poze?: PozePdf): Promise<PozaPagina[]> {
  if (!poze) return [];
  let pagini: PozaPagina[] & { total?: number };
  try {
    pagini = await poze(b);
  } catch (e) {
    if ((e as { name?: unknown } | null)?.name === "PasswordException") throw new PdfParola("This PDF needs its password.");
    return [];
  }
  if (typeof pagini.total === "number" && pagini.total > pagini.length) throw new PdfNecitit("Too many pages.");
  return pagini;
}

async function inPoze(pagini: PozaPagina[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (const p of pagini) {
    const img = await doc.embedJpg(p.jpeg);
    doc.addPage([p.w, p.h]).drawImage(img, { x: 0, y: 0, width: p.w, height: p.h });
  }
  return await doc.save();
}
