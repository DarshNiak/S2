import './survey.css';
import { codeOf, fromLatLon, loadWorld, toLatLon, type World } from '../world/data';
import { SurveyMap } from './map';
import { compose, exif, FLOORS, NEEDED, SHOTS, stamp, type Floor, type Rec } from './record';
import { Sensors } from './sensors';

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
/** Finished pictures per house: how many saved, or -1 for "cannot reach". Lives only on this phone. */
type Done = Record<string, Record<string, number>>;

async function run() {
  type Mem = { done: Done; code: string; floor: Floor; locked?: Rec | null };
  const KEY = 'sarikhurad.survey', load = (): Mem => { try { return { done: {}, code: '', floor: 'G', ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { done: {}, code: '', floor: 'G' }; } };
  const mem = load(), keep = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { say('#placewarn', 'This phone will not remember finished houses (private browsing).'); } };
  const say = (s: string, t: string) => { const e = $(s); if (e.textContent !== t) e.textContent = t; e.hidden = !t; }, begin = $<HTMLButtonElement>('#begin');
  let world: World; try { world = await loadWorld(`${import.meta.env.BASE_URL}world/`, () => {}); } catch { $('#permhelp').textContent = 'The map could not load. Check the internet and reload.'; begin.textContent = 'Not ready'; return; }
  begin.disabled = false; begin.textContent = 'Start';

  const sense = new Sensors(), video = $<HTMLVideoElement>('#video'), codes = new Map(world.buildings.map(b => [codeOf(b), b]));
  let stream: MediaStream | null = null, camOk = false, moved = false, shot = 'F', screenName = 'start', result: { file: File; rec: Rec; url: string } | null = null, lockedRec: Rec | null = null, note = '';
  const show = (n: string) => { screenName = n; document.querySelectorAll('.screen').forEach(e => e.classList.toggle('on', e.id === n)); if (n !== 'cam') stopCam(); if (n === 'place') refresh(); };

  // ---- camera
  const stopCam = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; };
  const openCam = async (deviceId?: string) => {
    stopCam(); const size = { width: { ideal: 4032 }, height: { ideal: 3024 } };
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: deviceId ? { deviceId: { exact: deviceId }, ...size } : { facingMode: { ideal: 'environment' }, ...size } });
    video.srcObject = stream; await video.play().catch(() => {});
    const own = stream.getVideoTracks()[0], list = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput' && !/front|user/i.test(d.label)), lens = $<HTMLSelectElement>('#lens');
    lens.replaceChildren(...list.map((d, i) => new Option(d.label.replace(/^Back /i, '').replace(/ Camera$/i, '') || `Camera ${i + 1}`, d.deviceId, false, d.deviceId === own.getSettings().deviceId))); lens.hidden = list.length < 2;
  };
  const camProblem = (e: unknown) => (e as Error).name === 'NotFoundError' ? 'No camera was found.' : (e as Error).name === 'NotAllowedError' ? 'Camera was refused. In Safari open the page menu beside the address, then Website Settings, set Camera to Allow, and reload.' : `The camera did not open (${(e as Error).name}). Close other apps that use it and try again.`;

  begin.addEventListener('click', async () => {
    begin.disabled = true; begin.textContent = 'Asking…';
    const mark = (p: string, ok: boolean) => { const e = $(`[data-p=${p}]`); e.className = ok ? 'yes' : 'no'; }, help: string[] = [];
    const motion = sense.askMotion();      // first, while the tap still counts
    const m = await motion; mark('motion', m); if (!m) help.push('Motion and compass are off, so pictures will have no angles. If you refused, close this tab, open the link again and choose Allow.');
    try { if (!navigator.mediaDevices) throw Object.assign(new Error(), { name: 'NotFoundError' }); await openCam(); camOk = true; } catch (e) { help.push(camProblem(e)); } stopCam(); mark('camera', camOk);
    const l = await sense.askLocation(); mark('location', l && !!sense.fix); if (!l) help.push('Location was refused. You can place the pin by hand, or allow it in iPhone Settings: Privacy & Security, Location Services, Safari Websites, While Using, with Precise Location on.'); else if (!sense.fix) help.push('No GPS position yet. It will appear when the phone finds one.');
    void navigator.storage?.persist?.().catch(() => false);
    begin.disabled = false; if (!help.length) return enter();
    $('#permhelp').replaceChildren(...help.map(t => Object.assign(document.createElement('p'), { textContent: t }))); begin.textContent = 'Try again'; $('#anyway').hidden = false;
  });
  $('#anyway').addEventListener('click', () => enter());

  // ---- map, house, picture, floor
  const code = $<HTMLInputElement>('#code');
  const map = new SurveyMap($<HTMLCanvasElement>('#map'), world, { pin: () => { moved = true; refresh(); }, house: b => { code.value = codeOf(b); pickHouse(); } });
  const count = (c: string) => NEEDED.filter(s => mem.done[c]?.[s]).length;
  map.state = c => { const n = count(c); return n === NEEDED.length ? 'done' : n || mem.done[c]?.X ? 'some' : ''; };
  const goTo = (c: string) => { const b = codes.get(c); if (b) { map.view.x = b.pts[0]; map.view.z = b.pts[1]; map.view.s = Math.max(map.view.s, 7); map.draw(); } };
  const firstOpen = () => NEEDED.find(s => !mem.done[mem.code]?.[s]) ?? 'X';
  const pickHouse = (fly = false) => { const v = code.value.trim().toUpperCase().replace(/^B?-?\s*(\d+)$/, 'B-$1'); if (codes.has(v)) code.value = v; mem.code = codes.has(v) ? v : ''; code.classList.toggle('bad', !!v && !mem.code); map.selected = mem.code; shot = firstOpen(); keep(); if (fly) goTo(mem.code); refresh(); };
  code.addEventListener('change', () => pickHouse(true)); code.addEventListener('keydown', e => { if (e.key === 'Enter') code.blur(); });
  const floors = (['G', '1', '2', 'T'] as Floor[]).map(k => { const t = FLOORS[k]; const b = document.createElement('button'); b.textContent = t.replace(' floor', ''); b.dataset.f = k; b.addEventListener('click', () => { mem.floor = k; keep(); refresh(); }); return b; }); $('#floors').append(...floors);
  const chips = Object.entries(SHOTS).map(([k, [t]]) => { const b = document.createElement('button'); b.dataset.s = k; b.dataset.t = t; b.addEventListener('click', () => { shot = k; refresh(); }); return b; }); $('#shots').append(...chips);
  $('#togps').addEventListener('click', () => { moved = false; live(); if (sense.fix) { map.view.x = map.pin.x; map.view.z = map.pin.z; } refresh(); });
  $('#tohouse').addEventListener('click', () => goTo(mem.code));
  $<HTMLInputElement>('#note').addEventListener('input', e => { note = (e.target as HTMLInputElement).value; });

  function refresh() {
    for (const b of floors) b.setAttribute('aria-pressed', String(b.dataset.f === mem.floor));
    for (const b of chips) { const n = mem.done[mem.code]?.[b.dataset.s!] ?? 0; b.textContent = `${n > 0 ? '✓ ' : n < 0 ? '– ' : ''}${b.dataset.t}`; b.className = n > 0 ? 'ok' : n < 0 ? 'skip' : ''; b.setAttribute('aria-pressed', String(b.dataset.s === shot)); }
    const n = count(mem.code); $('#progress').textContent = !mem.code ? '' : n === NEEDED.length ? 'Finished ✓' : `${n} of ${NEEDED.length}`; $('#tohouse').hidden = !mem.code;
    const help = $('#shothelp'); help.textContent = `${SHOTS[shot][1]} `;
    if (mem.code && shot !== 'X') { const off = mem.done[mem.code]?.[shot] === -1, b = document.createElement('button'); b.className = 'link'; b.textContent = off ? 'I can reach it' : 'Cannot reach this side'; b.addEventListener('click', () => { const d = mem.done[mem.code] ??= {}; if (off) delete d[shot]; else d[shot] = -1; keep(); if (!off) shot = firstOpen(); refresh(); }); help.append(b); }
    $<HTMLButtonElement>('#opencam').disabled = !camOk; $('#camshot').textContent = `${mem.code || 'No house code'} · ${SHOTS[shot][0]}: ${SHOTS[shot][1]}`; live(); map.draw();
  }

  // ---- live numbers
  function live() {
    const f = sense.fix, a = sense.aim();
    if (f) { const [x, z] = fromLatLon(world.meta, f.lat, f.lon); map.gps = { x, z, acc: f.acc }; if (!moved) map.pin = { x, z }; }
    map.heading = a?.heading ?? null;
    if (screenName === 'place') {
      const away = map.gps ? Math.hypot(map.gps.x - map.pin.x, map.gps.z - map.pin.z) : 0; $('#gps').textContent = f ? `GPS ±${f.acc < 10 ? f.acc.toFixed(1) : Math.round(f.acc)} m${moved ? ` · pin moved ${away.toFixed(1)} m` : ''}` : sense.geoError === 'refused' ? 'Location is off' : 'Finding GPS…';
      const far = moved && f && away > f.acc + 15 ? [`The pin is ${Math.round(away)} m from your GPS position. Is it still right?`] : [], half = world.meta.half, out = Math.abs(map.pin.x) > half || Math.abs(map.pin.z) > half ? ['You are outside the village map.'] : [];
      say('#placewarn', [...out, ...far, ...sense.warnings()].slice(0, 2).join(' ')); map.draw();
    }
    const t = a ? `${a.heading === null ? 'Heading –' : `${dir(a.heading)} ${a.heading.toFixed(0)}°`}   ${a.pitch >= 0 ? '↑' : '↓'} ${Math.abs(a.pitch).toFixed(0)}°   Tilt ${a.roll.toFixed(0)}°` : 'No angles', acc = `GPS ${f ? `±${Math.round(f.acc)} m` : '–'}   Compass ${sense.raw?.compassAcc != null && sense.raw.compassAcc >= 0 ? `±${sense.raw.compassAcc.toFixed(0)}°` : '–'}`;
    if (screenName === 'cam') { $('#hud').textContent = `${t}\n${acc}`; say('#camwarn', sense.warnings().join(' ')); $('#level').style.transform = `rotate(${a ? -a.roll : 0}deg)`; $('#level').classList.toggle('ok', !!a && Math.abs(a.roll) < 1.5); }
    if (screenName === 'native') { $('#nhud').textContent = `${t}\n${acc}`; say('#nwarn', sense.warnings().join(' ')); }
  }
  const dir = (h: number) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(h / 45) % 8];
  let waiting = false; sense.onChange = () => { if (!waiting && screenName !== 'start' && screenName !== 'review') { waiting = true; setTimeout(() => { waiting = false; live(); }, 80); } };
  setInterval(() => { if (screenName !== 'start' && screenName !== 'review') live(); }, 1000);

  const enter = () => {
    code.value = mem.code; map.selected = mem.code = codes.has(mem.code) ? mem.code : ''; const start = codes.get(mem.code || 'B-1775')!; map.pin = { x: start.pts[0], z: start.pts[1] }; moved = !sense.fix; show('place');
    map.view = { x: map.pin.x, z: map.pin.z, s: 6 }; shot = firstOpen(); refresh();
    if (mem.locked && Date.now() - Date.parse(mem.locked.time) < 36e5) { lockedRec = mem.locked; shot = lockedRec.shot; show('native'); showLocked(); live(); }
  };

  /** Everything known at this instant. */
  const snap = (mode: Rec['mode'], w = 0, h = 0, lens = '', zoom: number | null = null): Rec => {
    const [lat, lon] = toLatLon(world.meta, map.pin.x, map.pin.z), now = new Date();
    return { id: `S${Math.floor(now.getTime() / 1000).toString(36).toUpperCase()}`, time: stamp(now), mode, code: mem.code, shot, floor: mem.floor, note: note.trim(), gps: sense.fix && { ...sense.fix }, pin: { lat, lon, ...map.pin, moved }, aim: sense.aim(), raw: sense.raw && { ...sense.raw }, northAge: sense.north.at ? (now.getTime() - sense.north.at) / 1000 : null, w, h, lens, zoom };
  };
  const finish = async (src: CanvasImageSource | null, w: number, h: number, rec: Rec, warn = '') => {
    $('#busy').hidden = false; await new Promise(r => setTimeout(r, 30));
    try {
      const out = await compose(src, w, h, rec); if (result) URL.revokeObjectURL(result.url);
      const file = new File([out.blob], `${rec.code || 'no-code'}_${rec.shot}_${rec.id}.jpg`, { type: 'image/jpeg' }); result = { file, rec, url: URL.createObjectURL(file) }; $<HTMLImageElement>('#result').src = result.url;
      $('#rtitle').textContent = src ? 'Check the picture' : 'Details card'; $('#rinfo').textContent = `${rec.code || 'No house code'} · ${SHOTS[rec.shot][0]} · ${out.w} × ${out.h} · ${(file.size / 1e6).toFixed(1)} MB`; $('#save').textContent = 'Save to Photos'; $('#next').hidden = true;
      say('#rwarn', [warn, src && rec.w < w ? `Your phone could not make the full size, so it is ${rec.w} × ${rec.h}. Your original stays in Photos.` : ''].filter(Boolean).join(' ')); show('review');
    } catch (e) { say(screenName === 'native' ? '#nwarn' : '#camwarn', (e as Error).message); } finally { $('#busy').hidden = true; }
  };

  // ---- camera screen
  $('#opencam').addEventListener('click', async () => { show('cam'); live(); try { await openCam(); } catch (e) { show('place'); say('#placewarn', camProblem(e)); } });
  $('#camback').addEventListener('click', () => show('place'));
  $<HTMLSelectElement>('#lens').addEventListener('change', e => { openCam((e.target as HTMLSelectElement).value).catch(x => say('#camwarn', camProblem(x))); });
  $('#shutter').addEventListener('click', () => {
    const w = video.videoWidth, h = video.videoHeight, t = stream?.getVideoTracks()[0]; if (!w || !t) return;
    const still = document.createElement('canvas'); still.width = w; still.height = h; still.getContext('2d')!.drawImage(video, 0, 0);
    const rec = snap('browser', w, h, t.label, (t.getSettings() as { zoom?: number }).zoom ?? null); void finish(still, w, h, rec).then(() => { still.width = still.height = 0; });
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopCam(); else if (screenName === 'cam') openCam($<HTMLSelectElement>('#lens').value || undefined).catch(e => say('#camwarn', camProblem(e))); });

  // ---- iPhone Camera app
  const unlock = () => { lockedRec = mem.locked = null; keep(); $('#after').hidden = true; $('#locked').textContent = ''; $('#lock').textContent = 'Lock details'; };
  $('#opennative').addEventListener('click', () => { unlock(); show('native'); live(); }); $('#nback').addEventListener('click', () => show('place'));
  const showLocked = () => { if (!lockedRec) return; $('#after').hidden = false; const h = lockedRec.aim?.heading; $('#locked').textContent = `Locked at ${lockedRec.time.slice(11, 19)}${h != null ? `, heading ${h.toFixed(0)}°` : ''}. Now take the photo in the Camera app.`; $('#lock').textContent = 'Lock again'; };
  // kept on the phone as well: iPhone may reload this page while the Camera app is open
  $('#lock').addEventListener('click', () => { lockedRec = mem.locked = snap('card'); keep(); showLocked(); });
  $('#card').addEventListener('click', () => { if (lockedRec) void finish(null, 0, 0, { ...lockedRec }); });
  $<HTMLInputElement>('#pick').addEventListener('change', async e => {
    const inp = e.target as HTMLInputElement, f = inp.files?.[0]; inp.value = ''; if (!f || !lockedRec) return;
    const img = new Image(), url = URL.createObjectURL(f); img.src = url;
    try {
      await img.decode(); const x = exif(await f.arrayBuffer()), lens = x.focal35 ? `${x.focal35} mm lens` : 'lens unknown', taken = x.time ? Date.parse(x.time.replace(/^(\d+):(\d+):(\d+) /, '$1-$2-$3T')) : NaN, late = Math.abs(taken - Date.parse(lockedRec.time)) / 60000;
      await finish(img, img.naturalWidth, img.naturalHeight, { ...lockedRec, mode: 'iphone', lens, zoom: x.focal35 ? Math.round(x.focal35 / 26 * 10) / 10 : null }, late > 5 ? `This photo was not taken near the time you locked the details (${late < 120 ? `${Math.round(late)} minutes` : late < 2880 ? `${Math.round(late / 60)} hours` : `${Math.round(late / 1440)} days`} apart). Is it the right one?` : '');
    } catch { say('#nwarn', 'That picture could not be opened. Choose a photo from Photos.'); } finally { URL.revokeObjectURL(url); }
  });

  // ---- save
  $('#save').addEventListener('click', async () => {
    if (!result) return; const { file, rec } = result;
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
      else { const a = document.createElement('a'); a.href = result.url; a.download = file.name; a.click(); }
    } catch (e) { say('#rwarn', (e as Error).name === 'AbortError' ? 'Not saved yet. Press Save to Photos, then choose Save Image.' : 'The share sheet did not open. Press and hold the picture, then choose Save to Photos.'); $('#next').hidden = false; return; }
    say('#rwarn', ''); if (rec.mode !== 'browser') { mem.locked = null; keep(); } if (rec.code) { const d = mem.done[rec.code] ??= {}; d[rec.shot] = Math.max(0, d[rec.shot] ?? 0) + 1; keep(); }
    $('#save').textContent = 'Saved ✓  Save again'; $('#next').hidden = false; shot = firstOpen(); $('#next').textContent = !mem.code ? 'Next picture' : count(mem.code) === NEEDED.length ? 'House finished ✓' : `Next: ${SHOTS[shot][0]}`;
  });
  $('#retake').addEventListener('click', () => { if (result) shot = result.rec.shot; const m = result?.rec.mode; refresh(); if (m === 'browser') $('#opencam').click(); else { show('native'); live(); } });
  $('#next').addEventListener('click', () => { moved = !sense.fix; note = $<HTMLInputElement>('#note').value = ''; shot = firstOpen(); show('place'); if (sense.fix) { map.view.x = map.pin.x; map.view.z = map.pin.z; } });
}

if (new URLSearchParams(location.search).get('survey') !== '1') location.replace('./'); else void run();
