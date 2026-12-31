// The resume viewer loads these only for resumes that need them: scanned images, fonts that are not in the file,
// and Asian scripts. They come with pdfjs-dist, so they are copied before every dev start and build, and stay out of git.
import { cpSync, rmSync } from "node:fs";

const from = new URL("../node_modules/pdfjs-dist/", import.meta.url);
const to = new URL("../public/pdfjs/", import.meta.url);

rmSync(to, { recursive: true, force: true });
for (const folder of ["wasm", "standard_fonts", "cmaps", "iccs"]) {
  cpSync(new URL(`${folder}/`, from), new URL(`${folder}/`, to), { recursive: true });
}
