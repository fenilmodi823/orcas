/**
 * Trim the shipped Gaia DR3 binary to naked-eye stars (G <= 6.5) while
 * archiving the full G <= 11 extract to gitignored `data/sky/` and preserving
 * the original `ORCASKY1` magnitude scale verbatim so `normalisedBrightness`
 * produces bit-identical vertex brightness to the full catalogue.
 *
 * Usage:
 *   node scripts/data/bake-runtime-gaia-sky.mjs
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAGIC = 'ORCASKY1';
const HEADER_BYTES = 28;
const RECORD_BYTES = 10;
const MAX_MAGNITUDE = 6.5;
const MIN_ARCHIVE_STARS = 100_000;

const root = fileURLToPath(new URL('../..', import.meta.url));
const SHIPPED_PATH = join(root, 'frontend', 'public', 'sky', 'gaia-dr3-stars.bin');
const ARCHIVE_PATH = join(root, 'data', 'sky', 'gaia-dr3-stars-g11.bin');

function readAndValidateSky(filePath) {
  const buf = readFileSync(filePath);
  if (buf.byteLength < HEADER_BYTES) {
    throw new Error(`${filePath} is ${buf.byteLength} bytes, shorter than ${HEADER_BYTES}-byte header`);
  }
  const magic = buf.subarray(0, 8).toString('ascii');
  if (magic !== MAGIC) {
    throw new Error(`${filePath}: expected magic "${MAGIC}", found "${magic}"`);
  }
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const count = view.getUint32(8, true);
  const expected = HEADER_BYTES + count * RECORD_BYTES;
  if (buf.byteLength !== expected) {
    throw new Error(`${filePath}: header claims ${count} stars (${expected} B), got ${buf.byteLength} B`);
  }
  return { buf, view, count };
}

function ensureArchive() {
  if (existsSync(ARCHIVE_PATH)) return;
  if (!existsSync(SHIPPED_PATH)) {
    throw new Error(`Missing both archive (${ARCHIVE_PATH}) and shipped sky (${SHIPPED_PATH})`);
  }
  const { count } = readAndValidateSky(SHIPPED_PATH);
  if (count < MIN_ARCHIVE_STARS) {
    throw new Error(
      `Archive missing at ${ARCHIVE_PATH} and shipped sky has only ${count} stars (< ${MIN_ARCHIVE_STARS}); restore the full G<=11 binary or re-run fetch_gaia_sky.py`,
    );
  }
  mkdirSync(dirname(ARCHIVE_PATH), { recursive: true });
  copyFileSync(SHIPPED_PATH, ARCHIVE_PATH);
  console.log(`Archived ${count.toLocaleString()} stars to ${ARCHIVE_PATH}`);
}

ensureArchive();

const { buf: src, view: srcView, count: totalCount } = readAndValidateSky(ARCHIVE_PATH);
const magMin = srcView.getFloat32(12, true);
const magMax = srcView.getFloat32(16, true);
const magSpan = magMax - magMin || 1;

const keptOffsets = [];
for (let i = 0; i < totalCount; i++) {
  const offset = HEADER_BYTES + i * RECORD_BYTES;
  const mag = magMin + (src[offset + 8] / 254) * magSpan;
  if (mag <= MAX_MAGNITUDE) {
    keptOffsets.push(offset);
  }
}

const out = Buffer.allocUnsafe(HEADER_BYTES + keptOffsets.length * RECORD_BYTES);
src.copy(out, 0, 0, HEADER_BYTES);
out.writeUInt32LE(keptOffsets.length, 8);

for (let i = 0; i < keptOffsets.length; i++) {
  const srcOffset = keptOffsets[i];
  src.copy(out, HEADER_BYTES + i * RECORD_BYTES, srcOffset, srcOffset + RECORD_BYTES);
}

writeFileSync(SHIPPED_PATH, out);
console.log(
  `Baked ${keptOffsets.length.toLocaleString()} / ${totalCount.toLocaleString()} stars (G <= ${MAX_MAGNITUDE}) -> ${SHIPPED_PATH} (${out.byteLength.toLocaleString()} B)`,
);
