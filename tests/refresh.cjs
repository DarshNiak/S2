// Refresh button in the menu.  node tests/refresh.cjs [screenshot folder]   (after npm run build)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), dist = path.resolve(__dirname, '../dist');
let newer = false; const asked = [], ok = (c, t) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${t}`); if (!c) process.exitCode = 1; };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0], f = path.join(dist, u === '/' ? 'index.html' : u); asked.push(q.url); if (!f.startsWith(dist) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': 'max-age=600' }); let b = fs.readFileSync(f); if (newer && q.url.includes('check=')) b = String(b).replace(/index-[\w-]+\.js/, 'index-NEWER123.js'); r.end(b); });
(async () => {
  await new Promise(r => srv.listen(0, r)); const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 402, height: 780 }, hasTouch: true });
  p.on('pageerror', e => ok(false, e.message)); await p.addInitScript(() => localStorage.setItem('sarikhurad.quality', 'low'));
  const ready = () => p.waitForSelector('#loading.gone', { state: 'attached', timeout: 40000 }), url = `http://localhost:${srv.address().port}/`;
  await p.goto(url); await ready();
  const at = () => p.evaluate(() => [__game.walker.x, __game.walker.z]), junction = q => Math.hypot(q[0] + 171.9, q[1] + 860.4) < 1.5; ok(junction(await at()), 'the game starts at the T-junction by B-1775'); ok(!(await p.locator('#menubtn.new').count()), 'no red dot when the game is up to date');
  await p.evaluate(() => __game.jumpTo(-171, -838, 0)); await p.click('#menubtn');
  await p.context().setOffline(true); await p.click('#refresh'); await p.waitForFunction(() => /No internet/.test(document.querySelector('#updatenote').textContent)); ok(await p.isEnabled('#refresh'), 'offline: says so and keeps the game open'); await p.context().setOffline(false);
  asked.length = 0; await p.click('#refresh'); await p.waitForURL(/\?r=/, { waitUntil: 'commit' }); newer = true; await ready();
  ok(asked.some(u => u.startsWith('/world/world.json')), 'map files are fetched fresh'); const pos = await p.evaluate(() => JSON.parse(localStorage['sarikhurad.pos'])); const now = await at(); ok(Math.hypot(now[0] + 171, now[1] + 838) < 3 && Math.hypot(pos[0] + 171, pos[1] + 838) < 3, `you stay where you were (${pos})`);
  await p.waitForSelector('#menubtn.new', { state: 'attached', timeout: 10000 }); await p.click('#menubtn'); ok(/Get new version/.test(await p.textContent('#refresh')), 'a newer version shows a red dot and says so');
  if (process.argv[2]) await p.screenshot({ path: `${process.argv[2]}/refresh.png` }); 
  await p.goto(url); await ready(); ok(junction(await at()), 'opening the game again starts at the junction, not at the last place'); if (process.argv[2]) await p.screenshot({ path: `${process.argv[2]}/start.png` });
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
