import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Rect } from "@/lib/types";

export type Boxed = { id: string; page: number; rect: Rect };

// Sharp on paper for a box as wide as its page.
const WIDTH = 1400;
// A small box gains nothing past this, and a tall thin one would be too large to draw.
const MAX_SCALE = 4;

/** Only the boxed part of a page. */
export async function drawBox(pdf: PDFDocumentProxy, page: number, { x, y, w, h }: Rect, width: number): Promise<Blob> {
  const sheet = await pdf.getPage(page);
  const size = sheet.getViewport({ scale: 1 });
  const scale = Math.min(width / (w * size.width), MAX_SCALE);
  const viewport = sheet.getViewport({ scale, offsetX: -x * size.width * scale, offsetY: -y * size.height * scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * size.width * scale);
  canvas.height = Math.round(h * size.height * scale);
  // As for printing, since drawing for the screen stops while the tab is hidden.
  await sheet.render({ canvas, viewport, intent: "print" }).promise;
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The picture is empty"))), "image/png"));
}

/** Answers for every box, with nothing for one that can't be drawn. */
export async function drawBoxes(file: Promise<Blob>, boxes: Boxed[], onDrawn: (id: string, picture: Blob | null) => void): Promise<void> {
  let close: (() => Promise<void>) | undefined;
  try {
    // Loaded only now, since it is large and most sheets have no box.
    const [{ pdfjs, pdfOptions }, data] = await Promise.all([import("@/lib/pdfjs"), file.then((blob) => blob.arrayBuffer())]);
    const task = pdfjs.getDocument({ ...pdfOptions, data });
    close = () => task.destroy();
    const pdf = await task.promise;
    for (const { id, page, rect } of boxes) onDrawn(id, await drawBox(pdf, page, rect, WIDTH).catch(() => null));
  } catch {
    for (const { id } of boxes) onDrawn(id, null);
  } finally {
    void close?.();
  }
}
