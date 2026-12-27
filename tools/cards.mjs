/**
 * Draws the pictures in assets/ from the 3D scenes of the website.
 *
 *   node tools/cards.mjs ../UmarMushtaqMughal.github.io
 *
 * The website folder needs its node_modules (`npm install`). It is copied, never changed. Two rooms of the copy are
 * replaced by those in tools/rooms, for work that has no scene on the website. Needs Chrome.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const here = import.meta.dirname;
const site = path.resolve(process.argv[2] ?? '../UmarMushtaqMughal.github.io');
const assets = path.join(here, '..', 'assets');

/** The size of a card in the README. Pictures are three times as large, for sharp screens. */
const CARD = { width: 410, height: 300, scale: 3 };
const HERO = { width: 1240, height: 620 };

/** One card per area, all alike. `room` is the place in the film, `frames` how long the scene runs before the picture. */
const CARDS = [
  {
    file: 'web',
    room: 9,
    beat: 0,
    frames: 150,
    title: 'Web and 3D',
    text: 'My portfolio is a 3D film in the browser that composes its own music.',
  },
  {
    file: 'chips',
    room: 3,
    beat: 2,
    frames: 120,
    title: 'Chip design',
    text: 'RISC-V processors, a shared-memory cache and an engine for two ciphers.',
  },
  {
    file: 'cloud',
    room: 6,
    beat: 0,
    frames: 60,
    title: 'Cloud services',
    text: 'An event platform for AWS, and Docker services that talk through a queue.',
  },
  {
    file: 'tools',
    room: 2,
    beat: 0,
    frames: 120,
    title: 'Developer tools',
    text: 'Vide, an IDE for the terminal with live linting, simulation and waveforms.',
  },
  {
    file: 'data',
    room: 4,
    beat: 0,
    frames: 60,
    title: 'Data analysis',
    text: 'Chess analytics in Python that finds where players go wrong, and how often.',
  },
  {
    file: 'community',
    room: 8,
    beat: 0,
    frames: 150,
    title: 'Community',
    text: 'As ACM president: a hackathon for 200+ people. Also taught 100+ students.',
  },
];

const BUTTONS = [
  { file: 'button-film', label: 'Play the film', fill: '#e8132b', ink: '#ffffff' },
  { file: 'button-portfolio', label: 'Portfolio', fill: '#0c1518', ink: '#f1ede6' },
  { file: 'button-email', label: 'Email me', fill: '#0c1518', ink: '#f1ede6' },
];

/** A copy of the website with the two extra rooms in it. */
function copySite() {
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'profile-cards-'));
  const skip = new Set(['node_modules', '.git', 'dist']);
  fs.cpSync(site, copy, { recursive: true, filter: (from) => !skip.has(path.relative(site, from)) });
  fs.symlinkSync(path.join(site, 'node_modules'), path.join(copy, 'node_modules'), 'junction');
  const rooms = path.join(copy, 'src', 'stage', 'rooms');
  fs.cpSync(path.join(here, 'rooms'), rooms, { recursive: true });
  const index = path.join(rooms, 'index.js');
  const source = fs
    .readFileSync(index, 'utf8')
    .replace("import { npu } from './npu.js'", "import { data } from './data.js'")
    .replace("import { fifo } from './fifo.js'", "import { cloud } from './cloud.js'")
    .replace('npu, cache, fifo,', 'data, cache, cloud,');
  fs.writeFileSync(index, source);
  return copy;
}

function removeCopy(copy) {
  // The link goes first, so that nothing can reach through it into the website folder.
  fs.unlinkSync(path.join(copy, 'node_modules'));
  fs.rmSync(copy, { recursive: true, force: true });
}

const dataUrl = (type, bytes) => `data:${type};base64,${Buffer.from(bytes).toString('base64')}`;

function fontStyles() {
  const font = (name) => dataUrl('font/woff2', fs.readFileSync(path.join(site, 'src', 'assets', name)));
  return `
    @font-face { font-family: Anybody; font-weight: 880; font-stretch: 50% 100%; src: url(${font('anybody.woff2')}) }
    @font-face { font-family: Atkinson; font-weight: 400 700; src: url(${font('atkinson.woff2')}) }
    * { box-sizing: border-box; margin: 0 }
    body { background: transparent }`;
}

/** Serves the built copy on any free port. */
async function serve(folder) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
    '.woff2': 'font/woff2', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
  const server = http.createServer((request, response) => {
    const name = new URL(request.url, 'http://localhost').pathname;
    const file = path.join(folder, name === '/' ? 'index.html' : name);
    if (!fs.existsSync(file)) return response.writeHead(404).end();
    return response.writeHead(200, { 'Content-Type': types[path.extname(file)] ?? 'application/octet-stream' }).end(fs.readFileSync(file));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

/** Opens the film and stops it, so that it can be moved by hand. */
async function openFilm(browser, viewport, scale) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: scale });
  page.on('pageerror', (error) => console.error('page:', error.message));
  await page.goto(`${address}/?film&debug`);
  await page.waitForFunction(() => window.film?.complete, null, { timeout: 180_000 });
  await page.evaluate(() => window.film.stage.renderer.setAnimationLoop(null));
  return page;
}

async function filmScene(page, { room, beat, frames }) {
  const colors = await page.evaluate(
    ([index, at, count]) => {
      const { film } = window;
      const cue = film.cues[index];
      film.seek(cue.beat(Math.min(at, cue.beats - 1)) + 0.4 * cue.beatLength);
      for (let i = 0; i < count; i += 1) film.step(1 / 30);
      const style = getComputedStyle(film.sections[index]);
      return Object.fromEntries(['plate', 'plate-ink', 'wall'].map((name) => [name, style.getPropertyValue(`--${name}`)]));
    },
    [room, beat, frames],
  );
  await page.waitForTimeout(80);
  return { colors, picture: await page.screenshot({ type: 'png' }) };
}

/** The scene with a plate on it, as on a phone. */
function cardPage({ title, text }, { colors, picture }) {
  return `<style>${fontStyles()}
    .card { position: relative; width: ${CARD.width}px; height: ${CARD.height}px; overflow: hidden; border-radius: 8px;
      background: ${colors.wall} url(${dataUrl('image/png', picture)}) center / cover }
    .plate { position: absolute; inset: auto 10px 10px; padding: 13px 16px 14px; border-radius: 5px;
      background: ${colors.plate}; color: ${colors['plate-ink']} }
    h3 { font: 880 25px/1 Anybody; font-stretch: 72% }
    p { margin-top: 7px; font: 400 15.5px/1.32 Atkinson; text-wrap: balance }
    svg { position: absolute; top: 17px; right: 16px }
  </style>
  <div class="card"><div class="plate"><h3>${title}</h3><p>${text}</p>
    <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M3 13 13 3M5 3h8v8" /></svg>
  </div></div>`;
}

const buttonPage = ({ label, fill, ink }) => `<style>${fontStyles()}
  .button { display: inline-block; padding: 10px 18px 11px; border-radius: 5px; border: 1px solid #ffffff2e;
    background: ${fill}; background-clip: border-box; color: ${ink}; font: 700 16px/1.2 Atkinson }
  </style><span class="button">${label}</span>`;

const copy = copySite();
const vite = path.join(copy, 'node_modules', 'vite', 'bin', 'vite.js');
let server;
let address;
let browser;
try {
  execFileSync(process.execPath, [vite, 'build'], { cwd: copy, stdio: ['ignore', 'ignore', 'inherit'] });
  server = await serve(path.join(copy, 'dist'));
  address = `http://127.0.0.1:${server.address().port}`;
  const { chromium } = createRequire(path.join(site, 'package.json'))('playwright-core');
  browser = await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist'] });
  fs.mkdirSync(assets, { recursive: true });
  const only = process.argv[3]?.split(',');
  const wanted = (file) => !only || only.includes(file);

  if (wanted('hero')) {
    const page = await openFilm(browser, HERO, 2);
    await page.addStyleTag({ content: `.bar, .plan, .plan-toggle, .hero__cue { visibility: hidden !important }
      .hero__name { font-size: 140px !important }
      .hero__role { font-size: 38px !important }
      .hero__lede { font-size: 25px !important; line-height: 1.35 !important; max-width: 19em !important }` });
    await page.evaluate(() => {
      document.querySelector('.hero__role').textContent = 'Computer engineer';
      document.querySelector('.hero__lede').textContent = 'I build web apps, cloud services, developer tools and chips.';
      window.film.layout();
      for (let i = 0; i < 90; i += 1) window.film.step(1 / 30);
    });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(assets, 'hero.jpg'), type: 'jpeg', quality: 86, clip: { x: 0, y: 0, width: HERO.width, height: HERO.height - 10 } });
    await page.close();
  }

  const stage = await openFilm(browser, { width: CARD.width * CARD.scale, height: CARD.height * CARD.scale }, 1);
  await stage.addStyleTag({ content: 'body > :not(#stage) { visibility: hidden !important } body > * * { visibility: hidden !important }' });
  await stage.evaluate(() => {
    // The plate covers the lower third, so the scene goes above it.
    window.film.frameBeside = () => ({ width: 0.94, height: 0.62, x: 0, y: 0.33 });
    window.film.layout();
  });
  const table = await browser.newPage({ viewport: { width: 600, height: 400 }, deviceScaleFactor: CARD.scale });
  for (const card of CARDS.filter(({ file }) => wanted(file))) {
    await table.setContent(cardPage(card, await filmScene(stage, card)));
    await table.evaluate(() => document.fonts.ready);
    const target = path.join(assets, `${card.file}.webp`);
    const png = await table.locator('.card').screenshot({ type: 'png', omitBackground: true });
    const webp = await table.evaluate(async (url) => {
      const image = await createImageBitmap(await (await fetch(url)).blob());
      const canvas = new OffscreenCanvas(image.width, image.height);
      canvas.getContext('2d').drawImage(image, 0, 0);
      const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.86 });
      return [...new Uint8Array(await blob.arrayBuffer())];
    }, dataUrl('image/png', png));
    fs.writeFileSync(target, Buffer.from(webp));
    console.log('card', card.file, Math.round(webp.length / 1024), 'KB');
  }
  for (const button of BUTTONS.filter(({ file }) => wanted(file))) {
    await table.setContent(buttonPage(button));
    await table.evaluate(() => document.fonts.ready);
    await table.locator('.button').screenshot({ path: path.join(assets, `${button.file}.png`), omitBackground: true });
  }
} finally {
  await browser?.close();
  server?.closeAllConnections();
  server?.close();
  removeCopy(copy);
}
