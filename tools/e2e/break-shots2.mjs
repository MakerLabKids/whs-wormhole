// Element screenshots for the break guide (docs/break/img/raw-*.png). Admin login from ~/.config/wormhole/pi-password.
import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const OUT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../docs/break/img');
const only = process.argv[2];
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
async function el(name, url, sel, before) {
  if (only && only !== name) return;
  if (url) { await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 }).catch(e => console.log('goto', e.message)); await page.waitForTimeout(3000); }
  await page.addStyleTag({ content: 'header, .topbar, nav { position: static !important; }' }).catch(() => {});
  if (before) await before();
  const loc = page.locator(sel).first();
  await loc.scrollIntoViewIfNeeded().catch(() => {});
  await page.waitForTimeout(800);
  await loc.screenshot({ path: OUT + '/raw-' + name + '.png' }).then(() => console.log('shot', name)).catch(e => console.log('FAIL', name, e.message.split('\n')[0]));
}
const G = 'https://makerlabkids.github.io/whs-wormhole/shows.html';
await el('drawpad', G, '#drawpad');
await el('teams', null, '#gal-teams-box');
await el('code', null, '#code');
await el('anim', null, '#anim');
await el('sim', null, '.board');
const BIN = 'https://whs.makerlabkids.com/bin/671d7a8851462918';
await el('binpage', BIN, 'main', async () => { await page.setViewportSize({ width: 1100, height: 1000 }); });
await el('tile', 'https://whs.makerlabkids.com/', '.tile');
// signed in: the Messages and Shows cards
const pw = fs.readFileSync(os.homedir() + '/.config/wormhole/pi-password', 'utf8').split('\n')[0].trim();
const r = await page.request.post('https://whs.makerlabkids.com/api/login', { data: { name: 'admin', passphrase: pw } });
console.log('login', r.status());
await el('showcard', BIN, '.showcard');
await el('msgcard', BIN, '.msgcard');
await browser.close();
