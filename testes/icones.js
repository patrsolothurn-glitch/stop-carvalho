// Gera icon-192.png e icon-512.png.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  for (const n of [192, 512]) {
    const p = await b.newPage({ viewport: { width: n, height: n } });
    await p.setContent(`<body style="margin:0;width:${n}px;height:${n}px;background:#14143c;display:flex;align-items:center;justify-content:center">
      <div style="width:76%;height:76%;border-radius:18%;background:#ffd60a;color:#141414;display:flex;align-items:center;justify-content:center;font:900 ${n * 0.24}px system-ui">STOP</div>`);
    await p.screenshot({ path: `${__dirname}/../icon-${n}.png` });
  }
  await b.close();
})();
