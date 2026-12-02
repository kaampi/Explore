#!/usr/bin/env node
/**
 * Copies kaampi Comic's built-in image styles into Explore (docs/guide-setup.sv.md, "Alla Comics stilar
 * följer med"). Nothing in Comic is changed. Run it from Explore's folder:
 *
 *   node scripts/import-comic-styles.mjs <path to a checkout of kaampi/comic>
 *
 * It reads the styles from Comic's `src/stylesLibrary.ts` (which pulls in `src/painterlyStyles.ts`) and
 * each style's example picture from Comic's `public/`, and writes
 *   - src/library/imageStyles.json: `id`, `name`, `group`, `promptText` for every style, and
 *   - public/styles/<id>.webp: the example picture, at most 640 px wide and about 50-100 kB.
 * Comic's series settings (panel defaults, colour modes, the extra prompt parts) are not copied.
 * Needs ImageMagick (`convert`) for the pictures. The result is committed; the script is run again
 * only when Comic's styles change.
 */
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

/**
 * Some of Comic's example pictures are SVG files that only wrap one embedded raster picture. The
 * picture is taken out of the file, so no SVG renderer is needed. A real vector drawing is refused.
 */
function rasterFor(source, folder) {
  if (!source.toLowerCase().endsWith(".svg")) return source;
  const match = /<image[^>]*\shref="data:image\/(png|webp|jpeg);base64,([^"]+)"/.exec(
    readFileSync(source, "utf8"),
  );
  if (!match) throw new Error(`${source} is a vector drawing, not an embedded picture.`);
  const file = path.join(
    folder,
    `${path.basename(source, ".svg")}.${match[1] === "jpeg" ? "jpg" : match[1]}`,
  );
  writeFileSync(file, Buffer.from(match[2], "base64"));
  return file;
}

const comic = process.argv[2];
if (!comic || !existsSync(path.join(comic, "src", "stylesLibrary.ts"))) {
  console.error("Usage: node scripts/import-comic-styles.mjs <path to a checkout of kaampi/comic>");
  process.exit(1);
}
const root = path.resolve(import.meta.dirname, "..");
const MAX_WIDTH = 640;
const TARGET_KB = { min: 50, max: 100 };

// Comic's source is TypeScript: bundle the one file (and the painterly styles it imports) and load it.
const work = mkdtempSync(path.join(tmpdir(), "comic-styles-"));
try {
  const bundle = path.join(work, "styles.mjs");
  await build({
    entryPoints: [path.join(comic, "src", "stylesLibrary.ts")],
    outfile: bundle,
    bundle: true,
    format: "esm",
    platform: "node",
    logLevel: "error",
  });
  const { BUILTIN_STYLES } = await import(pathToFileURL(bundle).href);

  const outDir = path.join(root, "public", "styles");
  mkdirSync(outDir, { recursive: true });
  const catalog = [];
  const sizes = [];
  for (const style of BUILTIN_STYLES) {
    const reference = style.previewImage || style.linePreviewImage;
    if (!reference) throw new Error(`${style.id} has no example picture in Comic.`);
    const source = path.join(comic, "public", reference.replace(/^\//, ""));
    if (!existsSync(source)) throw new Error(`${style.id}: ${source} is missing.`);
    if (readFileSync(source).subarray(0, 40).toString().startsWith("version https://git-lfs"))
      throw new Error(
        `${source} is a Git LFS pointer. Clone without GIT_LFS_SKIP_SMUDGE, or run git lfs pull.`,
      );
    const input = rasterFor(source, work);
    const target = path.join(outDir, `${style.id}.webp`);
    // The highest quality that stays under the size limit, so a small picture is not blurred for nothing.
    let quality = 82;
    for (;;) {
      execFileSync("convert", [
        "-background",
        "white",
        input + "[0]",
        "-resize",
        `${MAX_WIDTH}x>`,
        "-strip",
        "-quality",
        String(quality),
        target,
      ]);
      if (statSync(target).size <= TARGET_KB.max * 1024 || quality <= 30) break;
      quality -= 6;
    }
    sizes.push(statSync(target).size);
    catalog.push({
      id: style.id,
      name: style.name,
      group: style.genre,
      promptText: style.promptText,
    });
  }
  writeFileSync(
    path.join(root, "src", "library", "imageStyles.json"),
    JSON.stringify(catalog, null, 2) + "\n",
  );
  const total = sizes.reduce((sum, size) => sum + size, 0);
  console.log(
    `${catalog.length} styles, ${(total / 1024 / 1024).toFixed(1)} MB of pictures ` +
      `(${Math.round(Math.min(...sizes) / 1024)}-${Math.round(Math.max(...sizes) / 1024)} kB each).`,
  );
} finally {
  rmSync(work, { recursive: true, force: true });
}
