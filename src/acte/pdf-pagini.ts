// A PDF paper's pages as pictures and text, for the black-out (./innegrire.ts): each page drawn by pdf.js at 200 dpi,
// and its text layer's pieces with their boxes in that picture's pixels. A page with (almost) no text is a scan: the
// caller reads it with OCR. pdf.js is passed in (the app loads it from its own files when a PDF is blacked out; the
// tests import pdfjs-dist), so the app's script does not carry it.
import type { LinieText } from "./innegrire.ts";

/** The part of pdf.js used here. */
export interface PdfJs {
  getDocument(src: { data: Uint8Array; standardFontDataUrl?: string; isEvalSupported?: boolean; useSystemFonts?: boolean; maxImageSize?: number; password?: string }): { promise: Promise<DocPdf>; destroy(): Promise<void> };
  Util: { transform(a: number[], b: number[]): number[] };
}
interface DocPdf {
  numPages: number;
  getPage(n: number): Promise<PaginaPdf>;
}
interface PaginaPdf {
  getViewport(o: { scale: number }): { width: number; height: number; transform: number[] };
  render(o: { canvasContext: unknown; canvas?: unknown; viewport: unknown }): { promise: Promise<void> };
  getTextContent(): Promise<{ items: { str?: string; transform?: number[]; width?: number }[] }>;
  cleanup(): void;
}

/** A canvas of the caller's: the page's own in the app, @napi-rs/canvas's in the tests. */
export interface PanzaPdf {
  width: number;
  height: number;
  getContext(t: "2d"): unknown;
}

export interface PaginaRandata<C extends PanzaPdf = PanzaPdf> {
  w: number;
  h: number;
  imagine: C;
  linii: LinieText[];
  /** Whether the page has a text layer worth the name (else: a scanned page, to read with OCR). */
  text: boolean;
}

/** Pages drawn at most this large on their longer side (A4 at 200 dpi is 2339). */
const MAX_LATURA = 2400;
/** An image larger than this many pixels inside a PDF is refused before it is decoded: no scan has one (600 dpi A4 is
 * 35 million), and a crafted one held pdf.js for seconds (attack test 2026-11-01, round 8, L8-2), as core/pdf-text.ts. */
export const MAX_PIXELI_IMAGINE = 50_000_000;
/** Letters and digits a page needs for its text layer to stand for it. */
const MIN_TEXT = 30;

/**
 * With `toate`, a PDF of more than `maxPagini` pages is refused (an error with `cod` "prea-multe") rather than cut short:
 * the desk's copies, where a copy missing its last pages looked complete (attack test 2026-10-31, N6).
 */
export async function randeazaPdf<C extends PanzaPdf>(pdfjs: PdfJs, date: Uint8Array, panza: (w: number, h: number) => C, o: { dpi?: number; standardFontDataUrl?: string; maxPagini?: number; toate?: boolean } = {}): Promise<PaginaRandata<C>[]> {
  const sarcina = pdfjs.getDocument({ data: date.slice(), isEvalSupported: false, useSystemFonts: true, maxImageSize: MAX_PIXELI_IMAGINE, ...(o.standardFontDataUrl ? { standardFontDataUrl: o.standardFontDataUrl } : {}) });
  const doc = await sarcina.promise;
  const out: PaginaRandata<C>[] = [];
  try {
    if (o.toate && doc.numPages > (o.maxPagini ?? 30)) throw Object.assign(new Error("too many pages"), { cod: "prea-multe" });
    for (let n = 1; n <= Math.min(doc.numPages, o.maxPagini ?? 30); n++) {
      const pag = await doc.getPage(n);
      const v1 = pag.getViewport({ scale: 1 });
      const scara = Math.min((o.dpi ?? 200) / 72, MAX_LATURA / Math.max(v1.width, v1.height));
      const v = pag.getViewport({ scale: scara });
      const w = Math.round(v.width), h = Math.round(v.height);
      const c = panza(w, h);
      const g = c.getContext("2d") as { fillStyle: string; fillRect(x: number, y: number, w: number, h: number): void };
      g.fillStyle = "#fff";
      g.fillRect(0, 0, w, h);
      await pag.render({ canvasContext: g, canvas: c, viewport: v }).promise;
      const linii: LinieText[] = [];
      let strambe = 0;
      const litere = (s: string) => s.replace(/[^\p{L}\p{N}]/gu, "").length;
      for (const it of (await pag.getTextContent()).items) {
        if (!it.str?.trim() || !it.transform) continue;
        const t = pdfjs.Util.transform(v.transform, it.transform);
        const inalt = Math.hypot(t[2], t[3]), x = t[4], y = t[5], lat = (it.width ?? 0) * scara;
        if (inalt < 1 || lat <= 0) continue;
        // The boxes below are for text running left to right on the drawn page. Text running any other way (a page
        // with /Rotate, a line turned in its content) would get a box on blank paper beside it, and the black-out's
        // check, reading the page as drawn, can't read sideways text either: a rotated statement was kept with its
        // IBAN readable (bug hunt 2026-11-21). A page made mostly of such text is read by OCR, which turns the page
        // upright first; a turned run on an upright page gets the box below.
        // A turned run on a page that is otherwise upright (an IBAN printed up the margin of a statement, round 27): the
        // box around the turned run, on the drawn page, given to each of its letters, so that a match anywhere in it
        // covers the whole run. Over-covering is the safe side; a page made mostly of turned text still goes to OCR.
        if (!(t[0] > 0 && Math.abs(t[1]) <= t[0] * 0.05 && t[3] < 0 && Math.abs(t[2]) <= -t[3] * 0.4)) {
          strambe += litere(it.str);
          const lung = Math.hypot(t[0], t[1]) || 1, bx = (t[0] / lung) * lat, by = (t[1] / lung) * lat;
          const xs: number[] = [], ys: number[] = [];
          for (const u of [-0.25, 1]) for (const s of [0, 1]) { xs.push(x + s * bx + u * t[2]); ys.push(y + s * by + u * t[3]); }
          const bbox = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
          linii.push({ text: it.str, bbox, chars: [...it.str].map((ch) => ({ text: ch, bbox })) });
          continue;
        }
        linii.push({ text: it.str, bbox: { x0: x, y0: y - inalt, x1: x + lat, y1: y + inalt * 0.25 } });
      }
      const drepte = linii.filter((l) => !l.chars).reduce((s, l) => s + litere(l.text), 0);
      const text = drepte >= MIN_TEXT && strambe <= drepte * 0.1;
      // A page read by OCR (mostly turned, or a scan) gets its boxes from that reading, not from these.
      out.push({ w, h, imagine: c, linii: text ? linii : linii.filter((l) => !l.chars), text });
      pag.cleanup();
    }
  } finally {
    await sarcina.destroy();
  }
  return out;
}

/**
 * A PDF's pages drawn one after another to be looked at in the app (attack test 2026-10-29, A3): no text layer, each
 * page at most `latura` pixels on its longer side, handed to `pagina` as soon as it is drawn.
 */
export async function desenezPaginile<C extends PanzaPdf>(pdfjs: PdfJs, date: Uint8Array, panza: (w: number, h: number) => C, pagina: (c: C, n: number, total: number) => Promise<boolean | void> | boolean | void, o: { latura?: number; maxPagini?: number; standardFontDataUrl?: string } = {}): Promise<number> {
  const sarcina = pdfjs.getDocument({ data: date.slice(), isEvalSupported: false, useSystemFonts: true, maxImageSize: MAX_PIXELI_IMAGINE, ...(o.standardFontDataUrl ? { standardFontDataUrl: o.standardFontDataUrl } : {}) });
  const doc = await sarcina.promise;
  const total = Math.min(doc.numPages, o.maxPagini ?? 300);
  try {
    for (let n = 1; n <= total; n++) {
      const pag = await doc.getPage(n);
      const v1 = pag.getViewport({ scale: 1 });
      const v = pag.getViewport({ scale: (o.latura ?? 1800) / Math.max(v1.width, v1.height) });
      const c = panza(Math.round(v.width), Math.round(v.height));
      const g = c.getContext("2d") as { fillStyle: string; fillRect(x: number, y: number, w: number, h: number): void };
      g.fillStyle = "#fff";
      g.fillRect(0, 0, c.width, c.height);
      await pag.render({ canvasContext: g, canvas: c, viewport: v }).promise;
      pag.cleanup();
      // The caller stops it by answering false (the viewer was closed).
      if ((await pagina(c, n, total)) === false) break;
    }
  } finally {
    await sarcina.destroy();
  }
  return total;
}
