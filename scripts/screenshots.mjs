/**
 * Regenerates the README screenshots.
 *
 *   npm run dev          # in one terminal
 *   npm run screenshots  # in another
 *
 * Drives a real Chrome (no bundled download) at 2x device pixel ratio, puts
 * each module into a specific state, pauses the simulation so the capture is
 * reproducible, and writes into docs/screenshots.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { platform } from 'node:os';
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
const OUT = 'docs/screenshots';
const VIEWPORT = { width: 1600, height: 1000, deviceScaleFactor: 2 };

const CANDIDATES =
  platform() === 'darwin'
    ? [
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/Applications/Chromium.app/Contents/MacOS/Chromium',
      ]
    : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];

function findChrome() {
  for (const path of CANDIDATES) {
    try {
      execFileSync('test', ['-x', path]);
      return path;
    } catch {
      /* keep looking */
    }
  }
  throw new Error(`No Chrome found. Tried:\n  ${CANDIDATES.join('\n  ')}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Click the control whose trimmed text matches exactly. */
async function clickText(page, selector, text) {
  await page.evaluate(
    (s, t) => {
      const el = [...document.querySelectorAll(s)].find((e) => e.textContent.trim() === t);
      if (!el) throw new Error(`no "${s}" labelled "${t}"`);
      el.click();
    },
    selector,
    text,
  );
}

const SHOTS = [
  {
    hash: 'lab',
    file: '01-pendulum-lab.png',
    async setup(page) {
      // A held step is the clearest single frame: the 1 m rod parks at a/g for
      // the whole manoeuvre while the Schuler rod never moves.
      await clickText(page, '.seg button', 'Step');
      await sleep(8000);
      await clickText(page, '.btn', 'Pause');
    },
  },
  {
    hash: 'centre',
    file: '02-centre-bob.png',
    async setup(page) {
      await sleep(5200);
      await clickText(page, '.seg button', 'Parked');
    },
  },
  {
    hash: 'null',
    file: '03-sensitivity.png',
    async setup() {
      await sleep(700);
    },
  },
  {
    hash: 'ins',
    file: '04-ins-error-loop.png',
    async setup(page) {
      await sleep(12000);
      await clickText(page, '.btn', 'Pause');
    },
  },
  {
    hash: '84',
    file: '05-eighty-four-minutes.png',
    async setup(page) {
      await sleep(2400);
      await clickText(page, '.seg button', 'Paused');
    },
  },
  {
    hash: 'math',
    file: '06-derivation.png',
    async setup() {
      await sleep(700);
    },
  },
];

const browser = await puppeteer.launch({
  executablePath: findChrome(),
  headless: true,
  defaultViewport: VIEWPORT,
  args: ['--hide-scrollbars', '--force-color-profile=srgb', '--font-render-hinting=none'],
});

try {
  mkdirSync(OUT, { recursive: true });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('  page error:', e.message));

  for (const shot of SHOTS) {
    // A full reload per shot keeps every simulation starting from t = 0.
    await page.goto(`${BASE}/#${shot.hash}`, { waitUntil: 'networkidle0' });
    await page.evaluate(() => document.fonts.ready);
    await sleep(400);
    await shot.setup(page);
    await sleep(250);
    await page.screenshot({ path: `${OUT}/${shot.file}` });
    console.log(`  wrote ${OUT}/${shot.file}`);
  }
} finally {
  await browser.close();
}
