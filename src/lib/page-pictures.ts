import type { PDFDocumentProxy } from "pdfjs-dist";

const WIDTH = 400;

/** A small picture of a drawn page. Nothing if the browser can't make one. */
export function shrink(canvas: HTMLCanvasElement): Promise<Blob | null> {
  const small = document.createElement("canvas");
  small.width = WIDTH;
  small.height = Math.max(1, Math.round((canvas.height / canvas.width) * WIDTH));
  const context = small.getContext("2d");
  if (!context) return Promise.resolve(null);
  context.imageSmoothingQuality = "high";
  // At once, since the page may be gone a moment later.
  context.drawImage(canvas, 0, 0, small.width, small.height);
  return new Promise((resolve) => small.toBlob(resolve, "image/jpeg", 0.8));
}

/** The first page, for a PDF nobody has opened yet. */
export async function pictureOf(pdf: PDFDocumentProxy): Promise<Blob | null> {
  try {
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: WIDTH / page.getViewport({ scale: 1 }).width });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    // As for printing, since drawing for the screen stops while the tab is hidden and the import would wait for it.
    await page.render({ canvas, viewport, intent: "print" }).promise;
    return await shrink(canvas);
  } catch {
    // Only a picture: the PDF itself opened.
    return null;
  }
}

/** The page on screen, unless it isn't drawn yet. */
export function drawnPage(page: number): HTMLCanvasElement | null {
  const canvas = document.querySelector<HTMLCanvasElement>(`[data-page="${page}"] canvas`);
  // React-PDF hides one until it is finished.
  return canvas && canvas.width > 0 && canvas.style.visibility !== "hidden" ? canvas : null;
}
