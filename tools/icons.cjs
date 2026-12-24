// Draws the Home Screen icons from public/icon.svg:  node tools/icons.cjs
// Needs Playwright with Chromium (npm install --no-save playwright).
const { chromium } = require('playwright'),
  fs = require('fs'),
  path = require('path');
const pub = path.resolve(__dirname, '../public'),
  drawing = fs.readFileSync(path.join(pub, 'icon.svg'), 'utf8').replace(' clip-path="url(#corners)"', '');
// Apple rounds the corners itself. Android may cut a "maskable" icon down to a circle, so more sky is shown around that
// one: the drawing goes on for 128 units outside its 512 unit frame.
const ICONS = [
  { file: 'icon-180.png', size: 180, corner: 0, extra: 0 },
  { file: 'icon-192.png', size: 192, corner: 0.2, extra: 0 },
  { file: 'icon-512.png', size: 512, corner: 0.2, extra: 0 },
  { file: 'icon-mask.png', size: 512, corner: 0, extra: 48 }
];
(async () => {
  const browser = await chromium.launch(),
    page = await browser.newPage();
  for (const { file, size, corner, extra } of ICONS) {
    const side = 512 + 2 * extra;
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<style>body { margin: 0 } svg { display: block; width: ${size}px; height: ${size}px; border-radius: ${corner * size}px }</style>` +
        drawing.replace('viewBox="0 0 512 512"', `viewBox="${-extra} ${-extra} ${side} ${side}"`)
    );
    await page.screenshot({ path: path.join(pub, 'icons', file), omitBackground: true });
  }
  await browser.close();
})();
