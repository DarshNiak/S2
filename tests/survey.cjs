// Survey camera in a phone-sized browser with a pretend camera, GPS and compass.  node tests/survey.cjs <folder for pictures>   (after npm run build)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const out = path.resolve(process.argv[2] || 'survey-shots'), dist = path.resolve(__dirname, '../dist'); fs.mkdirSync(out, { recursive: true });
const ok = (c, t) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${t}`); if (!c) process.exitCode = 1; };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => { const f = path.join(dist, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(dist) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const pose = { alpha: 200, beta: 50, gamma: 0, compass: 30, acc: 6 };      // leaning: north is learnt here
const phone = ({ share, motion = 'granted' }) => {
  DeviceOrientationEvent.requestPermission = async () => motion; window.pose = null;
  setInterval(() => { if (!window.pose || motion !== 'granted') return; const p = window.pose, e = new DeviceOrientationEvent('deviceorientation', { alpha: p.alpha, beta: p.beta, gamma: p.gamma }); Object.defineProperty(e, 'webkitCompassHeading', { value: p.compass }); Object.defineProperty(e, 'webkitCompassAccuracy', { value: p.acc }); dispatchEvent(e); }, 50);
  if (share) { window.shared = []; navigator.canShare = () => true; navigator.share = async d => { if (window.refuse) throw new DOMException('x', 'AbortError'); window.shared.push(d.files[0]); }; }
};
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }), errs = [], sent = [];
  const open = async (o = {}, perms = ['camera', 'geolocation']) => {
    const c = await b.newContext({ viewport: { width: 402, height: 681 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, permissions: perms, geolocation: { latitude: 20.80065, longitude: 72.94885, accuracy: 6 }, acceptDownloads: true });
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text())); p.on('request', r => { if (r.method() !== 'GET' || !(r.url().startsWith(url) || /^(blob|data):/.test(r.url()))) sent.push(r.url()); });
    await p.addInitScript(phone, { share: true, ...o }); return p;
  };
  const begin = async p => { await p.goto(`${url}?survey=1`); await p.waitForURL(/survey\.html\?survey=1/); await p.waitForFunction(() => document.querySelector('#begin').textContent === 'Start'); await p.evaluate(q => { window.pose = q; }, pose); await p.click('#begin'); };
  const grab = async (p, name) => { const d = await p.evaluate(async () => { const f = window.shared.at(-1), a = new Uint8Array(await f.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 9000) s += String.fromCharCode(...a.subarray(i, i + 9000)); return { n: f.name, t: f.type, b: btoa(s) }; }); fs.writeFileSync(path.join(out, name), Buffer.from(d.b, 'base64')); return d; };
  const fits = (p, sel) => p.evaluate(s => [...document.querySelectorAll(s)].filter(e => e.getClientRects().length).every(e => { const r = e.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1; }), sel);

  let p = await open(); await p.goto(`${url}survey.html`); await p.waitForURL(url, { waitUntil: 'commit' }); ok(true, 'the page without ?survey=1 goes back to the game'); await p.close();
  p = await open(); await begin(p); await p.waitForSelector('#place.on'); await p.waitForTimeout(400);
  ok(/±6\.0 m/.test(await p.textContent('#gps')), 'GPS accuracy is shown');
  await p.fill('#code', '1775'); await p.press('#code', 'Enter'); await p.waitForTimeout(100); ok(await p.inputValue('#code') === 'B-1775', 'house code is completed'); ok(/0 of 8/.test(await p.textContent('#progress')), 'guided list starts at 0 of 8');
  await p.click('#togps'); await p.waitForTimeout(200); const m = await p.locator('#map').boundingBox(); await p.mouse.move(m.x + m.width / 2, m.y + m.height / 2 - 26); await p.mouse.down(); await p.mouse.move(m.x + m.width / 2 + 30, m.y + m.height / 2 - 6, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(200);
  ok(/pin moved [4-6]\.\d m/.test(await p.textContent('#gps')), `pin can be dragged (${await p.textContent('#gps')})`);
  await p.click('[data-f="2"]'); await p.fill('#note', 'બાલ્કની test, rear'); ok(await fits(p, '#place button:not(.chips button), #place input'), 'map screen fits upright'); await p.screenshot({ path: `${out}/place.png` });
  await p.evaluate(() => { window.pose = { alpha: 200, beta: 86, gamma: 2, compass: 250, acc: 6 }; });      // upright: the compass itself is now nonsense
  await p.click('#opencam'); await p.waitForFunction(() => document.querySelector('#video').videoWidth > 0); await p.waitForTimeout(300); ok(/NE 28°/.test(await p.textContent('#hud')), `heading stays right when upright (${(await p.textContent('#hud')).replace('\n', ' | ')})`); ok(await fits(p, '#cam button'), 'camera fits upright'); await p.screenshot({ path: `${out}/cam.png` });
  await p.evaluate(() => { window.pose.acc = 35; }); await p.waitForTimeout(300); ok(/Compass is weak/.test(await p.textContent('#camwarn')), 'weak compass warns'); await p.evaluate(() => { window.pose.acc = 6; });
  await p.context().setGeolocation({ latitude: 20.80065, longitude: 72.94885, accuracy: 40 }); await p.waitForTimeout(1200); ok(/GPS is weak/.test(await p.textContent('#camwarn')), 'weak GPS warns'); await p.context().setGeolocation({ latitude: 20.80065, longitude: 72.94885, accuracy: 6 });
  await p.setViewportSize({ width: 756, height: 340 }); await p.waitForTimeout(300); ok(await fits(p, '#cam button'), 'camera fits sideways'); await p.screenshot({ path: `${out}/cam-side.png` });
  await p.click('#shutter'); await p.waitForSelector('#review.on'); await p.waitForTimeout(300); ok(await fits(p, '#review button'), 'review fits sideways'); await p.screenshot({ path: `${out}/review-side.png` }); await p.setViewportSize({ width: 402, height: 681 });
  await p.evaluate(() => { window.refuse = true; }); await p.click('#save'); await p.waitForTimeout(100); ok(/Not saved/.test(await p.textContent('#rwarn')) && !(await p.evaluate(() => localStorage['sarikhurad.survey'])).includes('"F":1'), 'closing the share sheet does not count as saved'); await p.evaluate(() => { window.refuse = false; });
  await p.click('#save'); await p.waitForTimeout(200); const f = await grab(p, 'browser.jpg'); ok(f.t === 'image/jpeg' && /^B-1775_F_S\w+\.jpg$/.test(f.n), `one JPG goes to the share sheet (${f.n})`); await p.screenshot({ path: `${out}/review.png` });
  await p.click('#next'); ok(/1 of 8/.test(await p.textContent('#progress')), 'front is ticked, 1 of 8'); await p.click('[data-s="B"]'); await p.click('text=Cannot reach this side'); ok(/2 of 8/.test(await p.textContent('#progress')), 'a side can be marked as not reachable');

  // iPhone Camera mode, with a 12 megapixel photo, and a page reload in the middle as iPhone may do
  await p.click('[data-s="L"]'); await p.click('#opennative'); await p.click('#lock'); await p.waitForTimeout(100); await p.screenshot({ path: `${out}/native.png` });
  await p.reload(); await p.waitForFunction(() => document.querySelector('#begin').textContent === 'Start'); await p.evaluate(q => { window.pose = q; }, pose); await p.click('#begin'); await p.waitForSelector('#native.on'); ok(await p.isVisible('#pick >> xpath=..'), 'locked details survive a reload');
  if (fs.existsSync(`${out}/native-in.jpg`)) { await p.setInputFiles('#pick', `${out}/native-in.jpg`); await p.waitForSelector('#review.on', { timeout: 60000 }); console.log('     ', await p.textContent('#rinfo'), '|', await p.textContent('#rwarn')); await p.click('#save'); await p.waitForTimeout(300); await grab(p, 'native.jpg'); await p.click('#next'); ok(/3 of 8/.test(await p.textContent('#progress')), 'finished pictures are remembered after a reload'); await p.click('#opennative'); await p.click('#lock'); }
  await p.click('#card'); await p.waitForSelector('#review.on'); await p.click('#save'); await p.waitForTimeout(200); await grab(p, 'card.jpg');
  await p.evaluate(() => { const k = 'sarikhurad.survey', s = JSON.parse(localStorage[k]); s.locked = null; for (const q of ['F', 'FL', 'L', 'BL', 'B', 'BR', 'R', 'FR']) s.done['B-1775'][q] = 1; localStorage[k] = JSON.stringify(s); }); await begin(p); await p.waitForSelector('#place.on'); await p.fill('#code', 'B-1755'); await p.press('#code', 'Enter'); await p.waitForTimeout(300); await p.setViewportSize({ width: 756, height: 340 }); await p.waitForTimeout(300); ok(await fits(p, '#place .mapbox button, #place .panel, #place .act button'), 'map fits sideways'); await p.screenshot({ path: `${out}/place-side.png` }); await p.close();

  p = await open({ motion: 'denied' }, []); await p.goto(`${url}?survey=1`); await p.waitForFunction(() => document.querySelector('#begin')?.textContent === 'Start'); await p.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('no', 'NotAllowedError'); }; }); await p.click('#begin'); await p.waitForSelector('#anyway:not([hidden])', { timeout: 30000 });
  const h = await p.textContent('#permhelp'); ok(/Camera was refused/.test(h) && /Location was refused/.test(h) && /Motion and compass are off/.test(h), 'each refusal is explained'); await p.screenshot({ path: `${out}/refused.png` }); await p.click('#anyway'); await p.waitForSelector('#place.on'); ok(await p.isDisabled('#opencam'), 'map still works after refusals'); await p.close();
  ok(!sent.length, `nothing is sent anywhere ${sent}`); ok(!errs.length, `no errors ${errs}`); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
