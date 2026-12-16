// Screenshots for the break guide (docs/break/): the live website and the lab guide on GitHub Pages.
//   cd tools/e2e && node break-shots.mjs [which]
import { chromium } from 'playwright';
import path from 'node:path';
const OUT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../docs/break/img');
const which = process.argv[2] || 'all';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
async function shot(name, url, fn) {
  if (which !== 'all' && which !== name) return;
  await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 }).catch(e => console.log('goto', name, e.message));
  await page.waitForTimeout(2500);
  if (fn) await fn();
  await page.screenshot({ path: OUT + '/raw-' + name + '.png', fullPage: true });
  console.log('shot', name);
}
await shot('wall', 'https://whs.makerlabkids.com/');
await shot('news', 'https://whs.makerlabkids.com/news/world');
await shot('shows', 'https://makerlabkids.github.io/whs-wormhole/shows.html');
await browser.close();
