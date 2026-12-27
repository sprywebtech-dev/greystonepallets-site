// Turns a WebRotate image folder (files ending "RR-CC.jpg") into one sheet per tilt row.
// Usage: node scripts/build-spin.mjs <images folder> <output folder> [--start=ROW-COL] [--check]
//   --start sets the opening view; --check only reports how many rows are duplicates; it writes nothing.
// A bottom row shares the sheet of its mirrored top row (half a turn on) when nearly all of their frames match.
// The few that differ are render mistakes (a frame saved twice, or two swapped): the one that fits its neighbours is kept.
import { readdir, mkdir, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const args = process.argv.slice(2);
const check = args.includes('--check');
// Opening view, as numbered in the source files: shows the deck, two sides and the fork openings.
const START = (args.find((a) => a.startsWith('--start='))?.slice(8) ?? '5-3').split('-').map(Number);
const [src, out] = args.filter((a) => !a.startsWith('--'));
if (!src || (!out && !check)) throw new Error('Usage: build-spin.mjs <images folder> <output folder> [--check]');

const SHEET_COLS = 6;
const AVIF_QUALITY = 50;
const WEBP_QUALITY = 70;
const MAX_WIDTH = 640;
const NEARLY_ALL = 0.8; // share of frames that must match before two rows share a sheet
const MATCH = 1; // mean grey difference (0-255) below which two frames are the same view

const grid = new Map(); // row number -> Map(column number -> file)
for (const name of await readdir(src)) {
  const m = name.match(/(\d\d)-\s*(\d\d)\.(?:jpe?g|png)$/i);
  if (!m) continue;
  const [r, c] = [Number(m[1]), Number(m[2])];
  if (!grid.has(r)) grid.set(r, new Map());
  grid.get(r).set(c, path.join(src, name));
}
if (!grid.size) throw new Error(`No RR-CC images in ${src}`);
const rows = [...grid.keys()].sort((a, b) => a - b).map((r) => [...grid.get(r)].sort((a, b) => a[0] - b[0]).map((x) => x[1]));
const cols = rows[0].length;
const startFile = [grid.get(START[0]), START[1]].reduce((row, c) => row?.get(c)) ?? rows[0][0];
// The renders show every pallet upside down (deck facing the floor). Each frame is turned half a circle, and the
// order is reversed both ways so that dragging still follows the pointer.
rows.reverse().forEach((r) => r.push(...r.splice(1).reverse()));
const load = (f) => sharp(f).rotate(180);
if (rows.some((r) => r.length !== cols)) throw new Error('Rows have different numbers of images');

const grey = (f) => load(f).greyscale().resize(300, 240, { fit: 'fill' }).raw().toBuffer();
const greys = await Promise.all(rows.map((r) => Promise.all(r.map(grey))));
const diff = (a, b) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length;

const sheets = []; // unique rows, by index into `rows`
const map = []; // tilt row -> [sheet index, column offset]
for (let r = 0; r < rows.length; r++) {
  const twin = rows.length - 1 - r;
  if (twin < r && cols % 2 === 0) {
    const odd = [...Array(cols).keys()].filter((c) => diff(greys[r][c], greys[twin][(c + cols / 2) % cols]) >= MATCH);
    const same = cols - odd.length;
    if (same >= cols * NEARLY_ALL) {
      // The largest jump to either neighbour: a repeated or swapped frame has a bigger one than the right frame.
      const jump = (row, c) => Math.max(diff(greys[row][c], greys[row][(c + 1) % cols]), diff(greys[row][c], greys[row][(c + cols - 1) % cols]));
      const fixes = odd.filter((c) => jump(r, c) < jump(twin, (c + cols / 2) % cols));
      for (const c of fixes) rows[twin][(c + cols / 2) % cols] = rows[r][c];
      if (odd.length) console.log(`  rows ${twin + 1}/${r + 1}: ${odd.length} mismatched frame(s), ${fixes.length} taken from row ${r + 1}`);
      map.push([map[twin][0], cols / 2]);
      continue;
    }
    if (same) console.log(`  row ${r + 1}: ${same}/${cols} frames match, kept`);
  }
  map.push([sheets.push(r) - 1, 0]);
}
console.log(`${path.basename(path.dirname(path.resolve(src)))}: ${rows.length} rows x ${cols}, ${sheets.length} unique rows`);
if (check) process.exit();

const size = await sharp(rows[0][0]).metadata();
const width = Math.min(size.width, MAX_WIDTH);
const height = Math.round((size.height * width) / size.width);
await mkdir(out, { recursive: true });
await Promise.all(
  sheets.map(async (r, i) => {
    const frames = await Promise.all(rows[r].map((f) => load(f).resize(width, height, { fit: 'fill' }).toBuffer()));
    const sheet = await sharp({
      create: { width: width * SHEET_COLS, height: height * Math.ceil(cols / SHEET_COLS), channels: 3, background: '#fff' },
    })
      .composite(frames.map((input, c) => ({ input, left: (c % SHEET_COLS) * width, top: Math.floor(c / SHEET_COLS) * height })))
      .png({ compressionLevel: 1 })
      .toBuffer();
    await sharp(sheet).avif({ quality: AVIF_QUALITY }).toFile(path.join(out, `row-${i}.avif`));
    await sharp(sheet).webp({ quality: WEBP_QUALITY }).toFile(path.join(out, `row-${i}.webp`));
  }),
);
const startRow = rows.findIndex((r) => r.includes(startFile));
const start = [startRow, rows[startRow].indexOf(startFile)];
await load(startFile).resize(width, height, { fit: 'fill' }).avif({ quality: 60 }).toFile(path.join(out, 'poster.avif'));
await load(startFile).resize(width, height, { fit: 'fill' }).webp({ quality: 82 }).toFile(path.join(out, 'poster.webp'));
await writeFile(path.join(out, 'spin.json'), JSON.stringify({ width, height, cols, sheetCols: SHEET_COLS, start, map }));

let total = 0;
for (let i = 0; i < sheets.length; i++) total += (await stat(path.join(out, `row-${i}.avif`))).size;
console.log(`AVIF rows: ${(total / 1e6).toFixed(2)} MB, poster: ${((await stat(path.join(out, 'poster.avif'))).size / 1e3).toFixed(1)} KB`);
