// Screenshots of the Make-your-own-show page (docs/shows.html) around the simulator, for a look:
//   cd tools/e2e && node shot-shows.mjs OUTDIR
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const DOCS = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../docs'), OUT = process.argv[2] || 'shots';
const server = http.createServer((req, res) => {
  const p = path.join(DOCS, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(DOCS) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
}).listen(8217, '127.0.0.1');
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
await page.goto('http://127.0.0.1:8217/shows.html'); await page.click('#sample'); await page.waitForTimeout(400);
await page.fill('#sim-name', 'Dirt Nerds');
await page.screenshot({ path: path.join(OUT, 'shows-top.png') });
await page.locator('#sim-h').scrollIntoViewIfNeeded(); await page.evaluate(() => window.scrollBy(0, -20)); await page.waitForTimeout(300);
await page.screenshot({ path: path.join(OUT, 'shows-sim-readings.png') });
await page.click('#sim-skip'); await page.waitForTimeout(300);
await page.screenshot({ path: path.join(OUT, 'shows-sim-show.png') });
await page.click('#sim-restart'); await page.waitForTimeout(300);
await page.locator('.board').screenshot({ path: path.join(OUT, 'shows-sim-board.png') });
await page.waitForTimeout(3600);
await page.locator('.board').screenshot({ path: path.join(OUT, 'shows-sim-marquee.png') });
await page.locator('#mine-h').scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
await page.screenshot({ path: path.join(OUT, 'shows-mine.png') });
await browser.close(); server.close();
