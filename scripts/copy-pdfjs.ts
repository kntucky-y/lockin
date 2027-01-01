import { cp, rm } from "node:fs/promises";

// What PDF.js fetches while drawing: character maps, standard fonts and image decoders, from its own version.
const from = new URL("../node_modules/pdfjs-dist/", import.meta.url);
const to = new URL("../public/pdfjs/", import.meta.url);
await rm(to, { recursive: true, force: true });
for (const folder of ["cmaps", "standard_fonts", "wasm", "iccs"]) {
  await cp(new URL(folder, from), new URL(folder, to), { recursive: true });
}
