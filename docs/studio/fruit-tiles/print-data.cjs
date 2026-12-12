// Step 1 of the print build: reads the gemstone model out of gemstone-v2.html and writes it as JSON for build-print.py.
//   node docs/studio/fruit-tiles/print-data.cjs <three.min.js r160> <Archivo Black woff2> <out.json>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const [threePath, fontPath, outFile] = process.argv.slice(2);
const PX = 512; // artwork resolution across the piece

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage();
  const font = fs.readFileSync(fontPath).toString('base64');
  await page.route('https://cdn.jsdelivr.net/**', (r) => r.fulfill({ contentType: 'application/javascript', body: fs.readFileSync(threePath, 'utf8') }));
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: `@font-face{font-family:'Archivo Black';font-weight:400;src:url(data:font/woff2;base64,${font}) format('woff2')}` }));
  const src = fs.readFileSync(path.join(__dirname, 'gemstone-v2.html'), 'utf8');
  await page.route('http://local.test/', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><html><head><meta charset="utf-8"></head><body>${src}</body></html>` }));
  await page.goto('http://local.test/');
  await page.waitForTimeout(3000);
  const pieces = [];
  for (let i = 0; i < 4; i++) pieces.push(await page.evaluate(([k, px]) => { const d = window.fruitMarketPrint(k, 24 / px); d.px = px; return d; }, [i, PX]));
  fs.writeFileSync(outFile, JSON.stringify(pieces));
  console.log('wrote', outFile, pieces.map((p) => p.id).join(', '));
  await browser.close();
})();
