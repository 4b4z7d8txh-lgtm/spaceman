// Makes the pictures on the knowledge cards from recipes in shots.json, using the game's own renderer.
//   node tools/cards/shoot.cjs [--only mars,venus-heat] [--kind space|ground] [--out folder]
// Needs Playwright with Chromium (npm install --no-save playwright). Writes 720 x 900 PNG files; pack.py turns them into WebP.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../..'), arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const OUT = path.resolve(arg('out', path.join(root, 'tools/cards/out'))), only = arg('only', '') ? arg('only').split(',') : null, kind = arg('kind', ''), W = 720, H = 900;
const shots = JSON.parse(fs.readFileSync(arg('shots', path.join(__dirname, 'shots.json')), 'utf8'));
const LAND = { caloris: 'mercury', phoebe: 'venus', namib: 'earth', taurus: 'moon', tranquility: 'moon', jezero: 'mars', olympus: 'mars', stickney: 'phobos', swift: 'deimos', loki: 'io', conamara: 'europa', uruk: 'ganymede', valhalla: 'callisto', ligeia: 'titan', baghdad: 'enceladus', messina: 'titania', verona: 'miranda', cap: 'triton', sputnik: 'pluto', serenity: 'charon' };

// --- code that runs inside the page -------------------------------------------------------------

/** End the landing at once and hide the interface. */
const settle = () => { const s = __app.director.scene; s._skipped = true; s.flight.land(); s._explore(); s.intro = 0; s.walker.frozen = false; __app.ui.hideTitle(); document.getElementById('ui').style.display = 'none'; __app.director.fade = 0; __app.director.fadeGoal = 0; };

/** Freeze the surface scene and photograph it with a free camera. */
const frame = async (o) => {
  const A = __app, d = A.director, s = d.scene, T = s.terrain, D = Math.PI / 180, cam = s.cam; s.update = () => {};
  const x = o.at[0], z = -o.at[1], y = T.height(x, z) + o.eye; let to;
  s.body.object.visible = !!o.suit;
  if (o.suit) { const [e, n, head] = o.suitAt || [o.to[0], o.to[1], 200]; s.walker.first = false; s.body.firstPerson(false); s.walker.place(e, -n, head); if (o.lift) { s.walker.lift = o.lift; s.walker.pos.y = T.height(e, -n) + o.lift; } for (let i = 0; i < 40; i++) s.walker._sync(0.05); if (o.lift) { s.body.object.position.y = T.height(e, -n) + o.lift; s.body.object.updateMatrixWorld(true); } }
  if (o.prints && s.prints && !s._pr) { s._pr = 1; const N = s.day.sun.clone(); for (let i = -6; i < 8; i++) { const px = o.to[0] + (i % 2 ? 0.11 : -0.11) + i * 0.10, pz = -o.to[1] - i * 0.33; T.normal(px, pz, 0.16, N); s.prints.add(px, T.height(px, pz), pz, Math.PI - 0.28, N); } s.prints.update(5); }
  const secs = o.secs ?? (o.devil || o.fx ? 14 : 1); for (let i = 0; i < secs * 20; i++) { s.t += 0.05; s.fx.update(0.05, s.t); s.smoke.update(0.05, cam); s.grains.update(0.05, d.height); }
  if (o.devil) { const v = s.fx.list.find((e) => e.list).list[0]; o.az = Math.atan2(v.x - x, -(v.z - z)) / D; }
  for (const e of s.extras) e.visible = !(o.bare && (() => { let lamp = false; e.traverse((q) => { if (q.userData.lamp) lamp = true; }); return lamp; })());        // bare: no survey markers
  if (o.orange) { const M = T.tiles[0].M, t0 = T.tiles[0]; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const cx = Math.floor(o.to[0] / t0.cell + t0.n / 2) + i, cz = Math.floor(-o.to[1] / t0.cell + t0.n / 2) + j, q = Math.hypot(i, j * 1.5), k = (cz * t0.n + cx) * 4 + 2; M[k] = Math.max(M[k], 255 * Math.max(0, Math.min(1, 1.25 - q / 2.4))); } T.u.tM0.value.needsUpdate = true; }
  cam.position.set(x, y, z);
  if (o.to) to = cam.position.clone().set(o.to[0], T.height(o.to[0], -o.to[1]) + o.to[2], -o.to[1]);
  else { const a = o.az * D, e = (o.el || 0) * D; to = cam.position.clone(); to.x += Math.sin(a) * Math.cos(e) * 20; to.y += Math.sin(e) * 20; to.z -= Math.cos(a) * Math.cos(e) * 20; }
  cam.up.set(0, 1, 0); cam.lookAt(to); cam.fov = o.fov || 50; cam.near = 0.1; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  if (s._craft) { s._craft.removeFromParent(); s._craft = null; }
  if (o.craft) { const { makeCraft } = await import('/tools/cards/craft.js'), c = makeCraft(o.craft), [cx, cy, cd] = o.craftAt, k = cd * Math.tan(cam.fov * D / 2); s.day.adopt(c); c.position.set(cx * k, cy * k, -cd).applyQuaternion(cam.quaternion).add(cam.position); c.rotation.set(...o.craftTurn, 'YXZ'); s.near.add(c); c.updateMatrixWorld(true); s._craft = c; }
  s.walker.first = false; s.gaze = null; s._lights(0); d.pipeline.u.uVisor.value = 0; s._vz = 0; if (o.exp) d.pipeline.u.uExposure.value *= o.exp; s._view(0); s.rocks?.update(x, z, true);
  const f = o.focus ? to.clone().set(o.focus[0], 0, -o.focus[1]) : o.to ? to.clone() : cam.position.clone().lerp(to, 0.4); f.y = T.height(f.x, f.z); s.shadows.reset(); s.shadows.update(s.near, f, s.day.sun); s.smoke.update(0.001, cam); s.plume.update(cam, 1); s.ship.object.visible = !o.hideShip; d.dirty = true;
};

// --- driver -------------------------------------------------------------------------------------

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { createServer } = await import(path.join(root, 'node_modules/vite/dist/node/index.js'));
  const page0 = `<!doctype html><html><head><base href="/"><style>html,body{margin:0;background:#000;overflow:hidden}</style></head><body><script type="module" src="/tools/cards/studio.js"></script></body></html>`;
  const server = await createServer({ root, configFile: false, base: '/', cacheDir: process.env.VITE_CACHE || path.join(root, 'node_modules/.vite-cards'), logLevel: 'warn', server: { port: 5300 + Math.floor(Math.random() * 600), hmr: false }, plugins: [{ name: 'studio', configureServer(s) { s.middlewares.use(async (q, res, next) => { if (q.url !== '/__studio') return next(); res.setHeader('content-type', 'text/html'); res.end(await s.transformIndexHtml(q.url, page0)); }); } }] });
  await server.listen(); const base = server.resolvedUrls.local[0], browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
  const open = async (route, seed) => { const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 }), page = await ctx.newPage(); page.setDefaultTimeout(240000); page.on('console', (m) => { if (m.type() === 'error') console.log('page:', m.text().slice(0, 600)); }); page.on('pageerror', (e) => console.log('page:', e.message.slice(0, 600))); if (seed) await page.addInitScript((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v)); }, seed); await page.goto(base + route); return { ctx, page }; };
  const until = async (page, f, a, ms = 400000) => { const t = Date.now(); while (!(await page.evaluate(f, a).catch(() => false))) { if (Date.now() - t > ms) throw new Error('timed out'); await page.waitForTimeout(200); } };
  const jobs = Object.entries(shots).filter(([id, s]) => !only || only.includes(id) || only.includes(s.w)).map(([id, s]) => ({ id, ...s })), space = jobs.filter((j) => !j.site), ground = jobs.filter((j) => j.site), t0 = Date.now();
  const save = async (page, id) => { await page.screenshot({ path: path.join(OUT, id + '.png'), timeout: 240000 }); console.log(id, Math.round((Date.now() - t0) / 1000) + ' s'); };
  if (space.length && kind !== 'ground') { const { ctx, page } = await open('__studio'); await until(page, () => window.__ready); for (const j of space) try { await page.evaluate((o) => window.__shot(o), j); await page.waitForTimeout(120); await save(page, j.id); } catch (e) { console.log('FAIL', j.id, e.message.slice(0, 300)); } await ctx.close(); }
  if (kind !== 'space') for (const key of [...new Set(ground.map((j) => j.site + (j.sun ? '@' + j.sun : '')))]) {
    const [site] = key.split('@'), list = ground.filter((j) => j.site + (j.sun ? '@' + j.sun : '') === key), { ctx, page } = await open('', { 'spaceman.save.v1': { launched: true, cards: {}, tutorial: {} }, 'spaceman.settings.v1': { quality: arg('tier', 'high'), hints: false, view: 'third' } });
    try {
      const ready = (n) => until(page, (name) => { const d = window.__app?.director; return !!(d?.scene && d.name === name && !d.switching && !document.getElementById('boot')); }, n); await ready('launch');
      if (list[0].sun) await page.evaluate(async ([id, sun, more]) => { const { SITES } = await import('/src/worlds/sites.js'); SITES[id].sun = sun; Object.assign(SITES[id], more || {}); }, [site, list[0].sun, list[0].change]);
      await page.evaluate(([w, s]) => { __app.game.titleUp = false; document.querySelector('.title')?.remove(); return __app.game.land(w, s); }, [LAND[site], site]); await ready('surface'); await page.evaluate(settle);
      for (const j of list) { await page.evaluate(frame, j); await page.waitForTimeout(400); await page.evaluate(() => new Promise((f) => { __app.director.dirty = true; requestAnimationFrame(() => requestAnimationFrame(f)); })); await save(page, j.id); }
    } catch (e) { console.log('FAIL', site, e.message.slice(0, 400)); }
    await ctx.close();
  }
  await browser.close(); await server.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
