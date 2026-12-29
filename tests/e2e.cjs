// Plays the built game in a real browser: npm run build && npm run e2e [-- <screenshot folder>]
const { chromium } = require('playwright'), { spawn } = require('child_process'), fs = require('fs');
const out = process.argv[2] || 'test-results'; fs.mkdirSync(out, { recursive: true });
const fail = m => { console.error('FAIL', m); process.exitCode = 1; };
(async () => {
  const srv = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', '4199', '--strictPort'], { stdio: 'ignore', detached: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (let i = 0; i < 40; i++) { try { await fetch('http://localhost:4199/'); break; } catch { await new Promise(r => setTimeout(r, 200)); } }
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, geolocation: { latitude: 20.7893, longitude: 72.9528, accuracy: 6 }, permissions: ['geolocation'] });
    const page = await ctx.newPage(), errors = [];
    page.on('console', m => { if (m.type() === 'error' || /THREE|shader/i.test(m.text())) errors.push(m.text().slice(0, 600)); }); page.on('pageerror', e => errors.push(String(e)));
    await page.goto('http://localhost:4199/'); await page.waitForSelector('#loading.gone', { state: 'attached', timeout: 60000 });
    const pos = () => page.evaluate(() => ({ x: __game.walker.x, z: __game.walker.z, v: __game.walker.speed }));
    // count drawn frames, not seconds: without a graphics chip a busy view draws only one or two a second, each worth 1/20 s of game time
    const frames = n => page.evaluate(n => new Promise(r => { const t = performance.now(), k = () => n-- > 0 ? requestAnimationFrame(k) : r(performance.now() - t); requestAnimationFrame(k); }), n), t20 = await frames(5); console.log('frames per second here:', (5000 / t20).toFixed(1));
    const a = await pos();
    // hold the thumbstick forward with a real touch, then tap Run and hold it again
    const cdp = await ctx.newCDPSession(page), touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    await touch('touchStart', [{ x: 120, y: 280, id: 1 }]); await touch('touchMove', [{ x: 120, y: 215, id: 1 }]); await frames(20);
    const b = await pos(); if (Math.hypot(b.x - a.x, b.z - a.z) < 1) fail('the thumbstick did not move the player'); if (b.v > 3.6) fail('jog too fast: ' + b.v);
    await touch('touchEnd', []); await page.touchscreen.tap(775, 310);
    await touch('touchStart', [{ x: 120, y: 280, id: 1 }]); await touch('touchMove', [{ x: 120, y: 215, id: 1 }]); await frames(20);
    const c = await pos(); if (c.v < 5) fail('Run did not speed the player up: ' + c.v);
    await page.screenshot({ path: `${out}/run.png` }); await touch('touchEnd', []);
    await frames(14); const d = await pos(); if (d.v > .5) fail('the player kept moving after letting go');
    // tap a real house and read its code, then find the same house from a GPS position on the map
    await page.evaluate(() => __game.jumpTo(255, 430, .2)); await page.waitForTimeout(1500);
    await page.touchscreen.tap(600, 120); await page.waitForTimeout(400);
    const code = await page.textContent('#code'); if (!/^B-\d+$/.test(code)) fail('tapping a house gave no code'); await page.screenshot({ path: `${out}/code.png` });
    await page.click('#mini'); await page.click('#locate'); await page.waitForTimeout(800); const hint = await page.textContent('#maphint'); if (!hint.includes('GPS')) fail('My location: ' + hint);
    await page.screenshot({ path: `${out}/gps.png` }); await page.click('#closemap');
    await page.click('#mini'); await page.waitForTimeout(600); await page.touchscreen.tap(420, 150); await page.screenshot({ path: `${out}/map.png` });
    await page.click('#go'); await page.waitForTimeout(1500); const e = await pos(); if (Math.hypot(e.x - d.x, e.z - d.z) < 30) fail('map travel did not move the player');
    console.log(JSON.stringify({ code, hint, start: a, jog: b, run: c, travelled: e })); if (errors.length) fail('console: ' + errors.slice(0, 5).join('\n'));
  } finally { await browser.close(); try { process.kill(-srv.pid); } catch { /* already gone */ } }
})().catch(e => { console.error(e); process.exitCode = 1; });
