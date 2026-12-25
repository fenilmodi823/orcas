/**
 * Convert shipped planetary, Earth, and Moon JPEG textures to WebP (q88,
 * effort 6) and generate Lanczos-resized mobile-tier WebP derivatives (q86,
 * effort 6) for coarse-pointer devices.
 *
 * Usage:
 *   node scripts/data/convert-textures-webp.mjs
 *
 * Idempotent once legacy `.jpg` sources are removed: if a source `.jpg` is
 * missing and its target `.webp` already exists, it is skipped cleanly.
 */
import { existsSync, readdirSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('../..', import.meta.url));
const TEXTURES_DIR = join(root, 'frontend', 'public', 'textures');

const FULL_WEBP_OPTIONS = { quality: 88, effort: 6 };
const MOBILE_WEBP_OPTIONS = { quality: 86, effort: 6 };

const MOBILE_TIERS = [
  { src: 'earth-day-4096.jpg', dest: 'earth-day-2048.webp', width: 2048, height: 1024 },
  { src: 'earth-night-3600.jpg', dest: 'earth-night-2048.webp', width: 2048, height: 1024 },
  { src: 'earth-clouds-2048.jpg', dest: 'earth-clouds-1024.webp', width: 1024, height: 512 },
  { src: 'moon-2048.jpg', dest: 'moon-1024.webp', width: 1024, height: 512 },
];

function formatKiB(bytes) {
  return `${(bytes / 1024).toFixed(1)} KiB`;
}

function formatDelta(before, after) {
  if (before <= 0) return '0.0%';
  const pct = (((after - before) / before) * 100).toFixed(1);
  return Number(pct) > 0 ? `+${pct}%` : `${pct}%`;
}

async function convertFullTextures() {
  const jpgFiles = readdirSync(TEXTURES_DIR)
    .filter((name) => name.toLowerCase().endsWith('.jpg'))
    .sort();

  if (jpgFiles.length === 0) {
    console.log('[skip] No .jpg source files remain in frontend/public/textures/.');
    return { count: 0, totalSrc: 0, totalOut: 0 };
  }

  let totalSrc = 0;
  let totalOut = 0;
  for (const name of jpgFiles) {
    const srcPath = join(TEXTURES_DIR, name);
    const outName = `${basename(name, '.jpg')}.webp`;
    const outPath = join(TEXTURES_DIR, outName);

    const srcBytes = statSync(srcPath).size;
    await sharp(srcPath).webp(FULL_WEBP_OPTIONS).toFile(outPath);
    const outBytes = statSync(outPath).size;

    totalSrc += srcBytes;
    totalOut += outBytes;
    console.log(
      `[full] ${name} -> ${outName}: ${srcBytes} B -> ${outBytes} B (${formatKiB(srcBytes)} -> ${formatKiB(outBytes)}, ${formatDelta(srcBytes, outBytes)})`,
    );
  }

  console.log(
    `[full summary] ${jpgFiles.length} files: ${totalSrc} B -> ${totalOut} B (${(totalSrc / 1_048_576).toFixed(2)} MiB -> ${(totalOut / 1_048_576).toFixed(2)} MiB, ${formatDelta(totalSrc, totalOut)})`,
  );
  return { count: jpgFiles.length, totalSrc, totalOut };
}

async function generateMobileTiers() {
  let totalOut = 0;
  let missingCount = 0;

  for (const tier of MOBILE_TIERS) {
    const srcPath = join(TEXTURES_DIR, tier.src);
    const outPath = join(TEXTURES_DIR, tier.dest);

    if (!existsSync(srcPath)) {
      if (existsSync(outPath)) {
        console.log(`[skip] ${tier.dest} already exists (source ${tier.src} removed).`);
        totalOut += statSync(outPath).size;
      } else {
        console.error(`[error] Missing both source ${tier.src} and target ${tier.dest}.`);
        missingCount += 1;
      }
      continue;
    }

    const srcBytes = statSync(srcPath).size;
    await sharp(srcPath)
      .resize(tier.width, tier.height, { kernel: sharp.kernel.lanczos3, fit: 'fill' })
      .webp(MOBILE_WEBP_OPTIONS)
      .toFile(outPath);
    const outBytes = statSync(outPath).size;
    totalOut += outBytes;
    console.log(
      `[mobile] ${tier.src} -> ${tier.dest} (${tier.width}x${tier.height}): ${srcBytes} B -> ${outBytes} B (${formatKiB(srcBytes)} -> ${formatKiB(outBytes)}, ${formatDelta(srcBytes, outBytes)})`,
    );
  }

  if (missingCount > 0) {
    throw new Error(`${missingCount} mobile tier texture(s) could not be generated.`);
  }
  console.log(`[mobile summary] ${MOBILE_TIERS.length} tiers total: ${totalOut} B (${(totalOut / 1_048_576).toFixed(2)} MiB)`);
}

await convertFullTextures();
await generateMobileTiers();
