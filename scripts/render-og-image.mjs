// @ts-check
/**
 * Render scripts/og-card.html to public/og-image.png (1200×627).
 *
 * Usage: npm run og:image
 * Requires Google Chrome or Chromium. Set CHROME_PATH to override discovery.
 * The card copy must keep the README names Bayline Loop and Juniper & Moss.
 */
import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access, mkdir, readFile, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WIDTH = 1200;
const HEIGHT = 627;
const MAX_BYTES = 300 * 1024;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const htmlPath = path.join(root, 'scripts', 'og-card.html');
const outPath = path.join(root, 'public', 'og-image.png');

/** @param {string} file */
async function isExecutable(file) {
  try {
    await access(file, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

async function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter((value) => Boolean(value));
  for (const candidate of candidates) {
    if (await isExecutable(candidate)) return candidate;
  }
  throw new Error('Chrome or Chromium not found. Set CHROME_PATH to the browser binary.');
}

/**
 * Headless Chrome on some machines keeps running after --screenshot returns.
 * Wait until the PNG exists and its size stops changing, then stop the process.
 * @param {string} file
 * @param {import('node:child_process').ChildProcess} child
 */
async function waitForPng(file, child) {
  const deadline = Date.now() + 20000;
  let lastSize = -1;
  let stableTicks = 0;
  while (Date.now() < deadline) {
    if (child.exitCode !== null && child.exitCode !== 0) {
      throw new Error(`Chrome exited with code ${child.exitCode} before writing the preview`);
    }
    try {
      const info = await stat(file);
      if (info.size > 500 && info.size === lastSize) {
        stableTicks += 1;
        if (stableTicks >= 2) return;
      } else {
        stableTicks = 0;
        lastSize = info.size;
      }
    } catch {
      stableTicks = 0;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('Timed out waiting for the preview PNG');
}

/** @param {Buffer} buf */
function pngSize(buf) {
  if (buf.length < 24 || buf.toString('ascii', 12, 16) !== 'IHDR') {
    throw new Error('Preview file is not a PNG');
  }
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

const source = await readFile(htmlPath, 'utf8');
if (!source.includes('Bayline Loop') || !source.includes('Juniper &amp; Moss')) {
  throw new Error('Preview copy must use the repo names Bayline Loop and Juniper & Moss');
}
if (source.includes('Juniper and Moss')) {
  throw new Error('Use the ampersand: Juniper & Moss');
}

const chrome = await findChrome();
await mkdir(path.dirname(outPath), { recursive: true });
await rm(outPath, { force: true });

const child = spawn(
  chrome,
  [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--allow-file-access-from-files',
    `--window-size=${WIDTH},${HEIGHT}`,
    `--screenshot=${outPath}`,
    '--virtual-time-budget=4000',
    pathToFileURL(htmlPath).href,
  ],
  { stdio: 'ignore' },
);

try {
  await waitForPng(outPath, child);
} finally {
  if (child.exitCode === null) child.kill('SIGTERM');
}

const buf = await readFile(outPath);
const { width, height } = pngSize(buf);
if (width !== WIDTH || height !== HEIGHT) {
  throw new Error(`Expected ${WIDTH}×${HEIGHT}, got ${width}×${height}`);
}
if (buf.length > MAX_BYTES) {
  throw new Error(`Preview is ${buf.length} bytes; keep it under ${MAX_BYTES}`);
}
console.log(`Wrote ${path.relative(root, outPath)} (${width}×${height}, ${buf.length} bytes)`);
