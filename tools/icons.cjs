// Draws the Home Screen icons from public/icon.svg:  node tools/icons.cjs
// Needs Playwright with Chromium (npm install --no-save playwright).
const { chromium } = require('playwright'),
  fs = require('fs'),
  path = require('path');
const pub = path.resolve(__dirname, '../public'),
  drawing = fs.readFileSync(path.join(pub, 'icon.svg'), 'utf8').match(/<\/?rect[^>]*>([\s\S]*)<\/svg>/)[1];
// Apple rounds the corners itself. Android may cut a "maskable" icon down to a circle, so its drawing keeps clear of the edge.
const ICONS = [
  { file: 'icon-180.png', size: 180, corner: 0, scale: 0.86 },
  { file: 'icon-192.png', size: 192, corner: 12, scale: 1 },
  { file: 'icon-512.png', size: 512, corner: 12, scale: 1 },
  { file: 'icon-mask.png', size: 512, corner: 0, scale: 0.7 }
];
(async () => {
  const browser = await chromium.launch(),
    page = await browser.newPage();
  for (const { file, size, corner, scale } of ICONS) {
    const shift = 32 * (1 - scale);
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" style="display:block">
        <rect width="64" height="64" rx="${corner}" fill="#07080a"/>
        <g transform="translate(${shift} ${shift}) scale(${scale})">${drawing}</g></svg>`
    );
    await page.screenshot({ path: path.join(pub, 'icons', file), omitBackground: true });
  }
  await browser.close();
})();
