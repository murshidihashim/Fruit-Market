// Writes one printable STL per gemstone piece from gemstone-v2.html (the same model the renders use).
//   node docs/studio/fruit-tiles/export-stl.cjs <path to three.min.js r160> <path to Archivo Black woff2> <outdir>
// The body is the faceted crystal. The fruit mark and the number tags stand 0.35 mm proud and the numerals 0.7 mm,
// on the front; the back carries the fruit mark only. Raised parts overlap the body, which slicers merge into one solid.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const [threePath, fontPath, outDir] = process.argv.slice(2);
const CELL = 0.2; // mm per relief cell
const SINK = 1.2; // how far a raised part reaches into the body
const LEVEL = [0, 0.35, 0.7];

function box(tris, x0, x1, y0, y1, z0, z1) {
  const p = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]]
    .forEach((f) => tris.push(p[f[0]], p[f[1]], p[f[2]]));
}
function relief(tris, grid, size, thick, back, scale) {
  const n = Math.round(size / CELL), h = thick / 2, c = CELL * scale; size *= scale;
  for (let j = 0; j < n; j++) {
    let k = 0;
    while (k < n) {
      const v = grid[j * n + k];
      if (!v) { k++; continue; }
      let e = k; while (e < n && grid[j * n + e] === v) e++;
      let x0 = k * c - size / 2, x1 = e * c - size / 2;
      const y1 = size / 2 - j * c, y0 = y1 - c;
      if (back) { const t = -x0; x0 = -x1; x1 = t; box(tris, x0, x1, y0, y1, -h - LEVEL[v], -h + SINK); } else box(tris, x0, x1, y0, y1, h - SINK, h + LEVEL[v]);
      k = e;
    }
  }
}
function stl(tris) {
  const b = Buffer.alloc(84 + tris.length / 3 * 50); b.write('Fruit Market gemstone piece (mm)', 0); b.writeUInt32LE(tris.length / 3, 80);
  for (let i = 0, o = 84; i < tris.length; i += 3, o += 50) {
    const [a, c, d] = [tris[i], tris[i + 1], tris[i + 2]];
    const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const nn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(nn[0], nn[1], nn[2]) || 1;
    nn.forEach((x, q) => b.writeFloatLE(x / l, o + 4 * q));
    [a, c, d].forEach((p, q) => p.forEach((x, r) => b.writeFloatLE(x, o + 12 + 12 * q + 4 * r)));
  }
  return b;
}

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
  fs.mkdirSync(outDir, { recursive: true });
  for (let i = 0; i < 4; i++) {
    const d = await page.evaluate(([k, cell]) => window.fruitMarketPrint(k, cell), [i, CELL]);
    const tris = [];
    for (let q = 0; q < d.tris.length; q += 3) tris.push([d.tris[q] * d.scale, d.tris[q + 1] * d.scale, d.tris[q + 2]]); // the model is drawn on one circle and sized here
    const body = tris.length / 3;
    relief(tris, d.front, d.size, d.thick, false, d.scale);
    relief(tris, d.back, d.size, d.thick, true, d.scale);
    const file = path.join(outDir, `${d.id}-${d.n}-sides.stl`);
    fs.writeFileSync(file, stl(tris));
    console.log(file, 'body triangles', body, 'all triangles', tris.length / 3);
  }
  await browser.close();
})();
