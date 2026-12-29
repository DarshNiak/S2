import * as THREE from 'three';
import './style.css';
import { Input } from './input';
import { Dog } from './player/dog';
import { Walker } from './player/controller';
import { VillageMap } from './ui/map';
import { setUpdates } from './ui/update';
import { buildBuildings, buildSigns } from './world/buildings';
import { codeOf, loadWorld, toLatLon, type Building } from './world/data';
import { buildRoads, loadRoadMaps, roadDetail, roadLift, Roadside } from './world/roads';
import { buildSky, HAZE, SUN } from './world/sky';
import { Terrain } from './world/terrain';
import { noiseTexture, loadPhotos } from './world/textures';
import { Grass, Trees, type TreeRange } from './world/trees';
import { buildWater } from './world/water';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const QUALITY: Record<string, { dpr: number; view: number; shadow: number; grass: boolean; trees: TreeRange }> = {
  low: { dpr: 1, view: 600, shadow: 0, grass: false, trees: { near: 26, mid: 90, soft: 90, far: 560 } },
  medium: { dpr: 1.5, view: 900, shadow: 1024, grass: true, trees: { near: 42, mid: 150, soft: 480, far: 850 } },
  high: { dpr: 2, view: 1300, shadow: 2048, grass: true, trees: { near: 65, mid: 240, soft: 850, far: 1250 } },
};
const store = { get: (k: string) => { try { return localStorage.getItem(`sarikhurad.${k}`); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(`sarikhurad.${k}`, v); } catch { /* private mode */ } } };

async function start() {
  const bar = $('#bar'), base = `${import.meta.env.BASE_URL}world/`;
  const noise = noiseTexture(), [world, ground, roadMaps] = await Promise.all([loadWorld(base, f => { bar.style.width = `${f * 80}%`; }), new THREE.TextureLoader().loadAsync(`${base}ground.webp`), loadRoadMaps(base, noise), loadPhotos(base)]);
  $('#loadtext').textContent = 'Building the village…';
  await new Promise(r => setTimeout(r, 30));

  const renderer = new THREE.WebGLRenderer({ canvas: $<HTMLCanvasElement>('#view'), antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, .12, 6000), time = { value: 0 }, fog = new THREE.Fog(HAZE, 60, 1000); scene.fog = fog;
  scene.add(new THREE.HemisphereLight(0xcfe2f2, 0x8a7a58, 1.75));
  const sun = new THREE.DirectionalLight(0xffecd0, 3.1); sun.shadow.bias = -.0006; sun.shadow.normalBias = .05;
  const sc = sun.shadow.camera; sc.left = sc.bottom = -48; sc.right = sc.top = 48; sc.near = 1; sc.far = 220; scene.add(sun, sun.target);

  const sky = buildSky(time), terrain = new Terrain(world, ground, noise), houses = buildBuildings(world), trees = new Trees(world, time), grass = new Grass(world, time), roadside = new Roadside(world);
  const water = buildWater(world, noise, new THREE.Color(.62, .72, .78), time); (water.material as THREE.ShaderMaterial).uniforms.uSun.value = SUN;
  scene.add(sky, terrain.group, water, buildRoads(world, roadMaps), roadside.group, houses.group, buildSigns(world), trees.group, grass.mesh);
  bar.style.width = '100%';

  const hero = new Dog(); scene.add(hero.root);
  const input = new Input($('#view')), spawn = { x: -171.9, z: -860.4, ang: -.1 }, walker = new Walker(world, spawn.x, spawn.z); walker.place(spawn.x, spawn.z); walker.heading = spawn.ang;      // the T-junction by B-1775, looking down the lane
  // every visit starts there; only the menu's Refresh button (?r=) brings you back to where you were
  const refreshed = new URLSearchParams(location.search).has('r'); if (refreshed) history.replaceState(null, '', './');
  if (refreshed) try { const s = JSON.parse(store.get('pos') ?? 'null'); if (Array.isArray(s) && s.every(Number.isFinite)) { walker.place(s[0], s[1]); walker.heading = s[2]; } } catch { /* start at the junction */ }
  input.yaw = walker.heading + Math.PI;
  const map = new VillageMap(world, ground.image as HTMLImageElement, (x, z) => { walker.place(x, z); snap = true; }, b => choose(b), open => { input.enabled = !open; input.reset(); });

  // tap a house: outline it and show the code that goes with its photos
  const card = $('#card'), copy = $('#copy'), edges = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffd21f, depthTest: false, transparent: true })), ray = new THREE.Raycaster();
  edges.renderOrder = 50; edges.frustumCulled = false; edges.visible = false; scene.add(edges);
  const choose = (b: Building | null) => {
    edges.visible = !!b; card.hidden = !b; if (!b) return;
    const n = b.pts.length / 2, v: number[] = []; let x = 0, z = 0, base = -Infinity, front = 0;
    for (let i = 0; i < n; i++) { x += b.pts[i * 2] / n; z += b.pts[i * 2 + 1] / n; base = Math.max(base, world.heightAt(b.pts[i * 2], b.pts[i * 2 + 1])); }
    const lens = Array.from({ length: n }, (_, i) => { const j = (i + 1) % n, [ax, az, bx, bz] = [b.pts[i * 2], b.pts[i * 2 + 1], b.pts[j * 2], b.pts[j * 2 + 1]]; v.push(ax, base + .4, az, bx, base + .4, bz, ax, base + b.h + .4, az, bx, base + b.h + .4, bz, ax, base + .4, az, ax, base + b.h + .4, az); return Math.hypot(bx - ax, bz - az); });
    lens.forEach((l, i) => { if (l > lens[front]) front = i; });
    edges.geometry.dispose(); edges.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    const [lat, lon] = toLatLon(world.meta, x, z);
    $('#code').textContent = codeOf(b); $('#size').textContent = `${lens[front].toFixed(1)} × ${lens[(front + 1) % n].toFixed(1)} m, about ${b.h.toFixed(1)} m high`;
    $<HTMLAnchorElement>('#gmaps').href = `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lon.toFixed(6)}`; copy.textContent = 'Copy code';
  };
  input.onTap = (px, py) => {
    ray.setFromCamera(new THREE.Vector2((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2), camera); ray.far = 160;
    const hit = ray.intersectObjects(houses.group.children.filter(o => o.visible), true)[0], land = hit && ray.intersectObjects(terrain.group.children.filter(o => o.visible), false)[0];
    choose(hit && !(land && land.distance < hit.distance - .5) ? world.buildingAt(hit.point.x, hit.point.z, 2) : null);
  };
  $('#closecard').addEventListener('click', () => choose(null));
  copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText($('#code').textContent!); copy.textContent = 'Copied'; } catch { copy.textContent = 'Write it down'; } });

  let q = store.get('quality') ?? 'auto', cur = '', snap = true;
  const setQuality = (name: string) => {
    if (!(name in QUALITY)) name = 'medium'; cur = name; const c = QUALITY[name]; roadDetail.lite = name === 'low';
    renderer.setPixelRatio(Math.min(devicePixelRatio, c.dpr)); renderer.shadowMap.enabled = sun.castShadow = c.shadow > 0;
    if (c.shadow) { sun.shadow.mapSize.set(c.shadow, c.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    fog.far = c.view; fog.near = c.view * .08; scene.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.needsUpdate = true; }); resize();
  };
  const resize = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 70 : 60; camera.updateProjectionMatrix(); };
  addEventListener('resize', resize); setQuality(q === 'auto' ? 'medium' : q);

  const sel = $<HTMLSelectElement>('#quality'), dlg = $<HTMLDialogElement>('#menu'); sel.value = q;
  sel.addEventListener('change', () => { q = sel.value; store.set('quality', q); setQuality(q === 'auto' ? 'medium' : q); slow = 0; });
  $('#menubtn').addEventListener('click', () => { dlg.showModal(); input.enabled = false; input.reset(); });
  $('#closemenu').addEventListener('click', () => dlg.close()); dlg.addEventListener('close', () => { input.enabled = true; });
  $('#home').addEventListener('click', () => { walker.place(spawn.x, spawn.z); walker.heading = spawn.ang; input.yaw = spawn.ang + Math.PI; snap = true; dlg.close(); });
  addEventListener('keydown', e => { if (e.code === 'KeyM' && !e.repeat && !dlg.open) map.toggle(); });
  const save = () => store.set('pos', JSON.stringify([+walker.x.toFixed(2), +walker.z.toFixed(2), +walker.heading.toFixed(3)]));
  document.addEventListener('visibilitychange', save); addEventListener('pagehide', save); setInterval(save, 5000);
  setUpdates($('#refresh'), $('#menubtn'), $('#updatenote'), save);

  const look = new THREE.Vector3(), where = $('#where'); let dist = 3.4, over = 0, last = performance.now(), slow = 0, frames = 0, since = last, tick = 0, named = 0, smoothY = walker.y, under = world.nearestRoad(walker.x, walker.z);
  const frame = (now: number) => {
    const real = (now - last) / 1000, dt = Math.min(.05, real); last = now; time.value += dt;
    const i = input.read(dt), s = Math.sin(input.yaw), c = Math.cos(input.yaw);
    walker.step(dt, { x: i.x * c - i.y * s, z: -i.x * s - i.y * c, run: i.run, jump: i.jump });
    if (i.y > .2 && Math.abs(i.x) > .1 && now / 1000 - input.lastLook > 1.2) input.yaw -= i.x * dt * .9;      // camera drifts round behind a turning walker
    smoothY = snap ? walker.y : smoothY + (walker.y - smoothY) * (1 - Math.exp(-(walker.grounded ? 14 : 40) * dt));
    if (tick % 6 === 0 || snap) under = world.nearestRoad(walker.x, walker.z); const off = Math.hypot(walker.x - under.x, walker.z - under.z); hero.root.position.set(walker.x, smoothY + (walker.y - world.heightAt(walker.x, walker.z) < .02 || !walker.grounded ? roadLift(off - under.w / 2, under.w / 2) : 0), walker.z); hero.root.rotation.y = walker.heading; hero.update(dt, walker.speed, walker.grounded, walker.vy, walker.wade);

    // third-person camera that stays out of walls and above the ground
    look.set(walker.x + c * .2, smoothY + .95, walker.z - s * .2);
    const back = (pitch: number) => { const h = Math.cos(pitch), y = Math.sin(pitch); for (let d = .4; d <= input.zoom; d += .2) if (world.blocked(look.x + s * h * d, look.y + y * d, look.z + c * h * d)) return Math.max(.5, d - .35); return input.zoom; };
    let want = 0, rise = 0; for (const r of [0, .2, .4, .6, .85]) { const w = back(Math.min(1.3, input.pitch + r)); if (w > want + .3) { want = w; rise = r; } if (want > input.zoom * .75) break; }      // look over a gate or hedge behind the dog
    over = snap ? rise : over + (rise - over) * (1 - Math.exp(-5 * dt)); const pitch = Math.min(1.3, input.pitch + over); want = back(pitch);
    const cp = Math.cos(pitch), dx = s * cp, dy = Math.sin(pitch), dz = c * cp;
    dist = snap || want < dist ? want : dist + (want - dist) * (1 - Math.exp(-4 * dt));
    camera.position.set(look.x + dx * dist, look.y + dy * dist, look.z + dz * dist);
    camera.position.y = Math.max(camera.position.y, world.heightAt(camera.position.x, camera.position.z) + .3, world.waterAt(camera.position.x, camera.position.z) + .2);
    camera.lookAt(look); hero.root.visible = dist > .8; snap = false;

    const Q = QUALITY[cur]; terrain.update(walker.x, walker.z, Q.view); houses.update(walker.x, walker.z, Q.view); trees.update(walker.x, walker.z, Q.trees); grass.update(walker.x, walker.z, Q.grass); roadside.update(walker.x, walker.z, Q.grass);
    sky.position.copy(camera.position);
    const t = 96 / (Q.shadow || 1024), sx = Math.round(walker.x / t) * t, sz = Math.round(walker.z / t) * t;                 // whole-texel steps stop shadow shimmer
    sun.target.position.set(sx, walker.y, sz); sun.position.copy(SUN).multiplyScalar(110).add(sun.target.position);
    renderer.render(scene, camera);

    if (++tick % 3 === 0) map.update(walker.x, walker.z, walker.heading, input.yaw);
    if (now - named > 400) { named = now; const r = world.nearestRoad(walker.x, walker.z), v = world.villageAt(walker.x, walker.z), p = world.meta.places.find(o => Math.hypot(o.x - walker.x, o.z - walker.z) < 70); where.textContent = [p?.n ?? (r.d < 8 ? r.name : undefined), v].filter(Boolean).join(' · ') || 'Near Sarikhurad'; }
    frames++;
    if (now - since > 3000) {               // auto quality: step down if the device struggles for 6 s
      const fps = frames * 1000 / (now - since); frames = 0; since = now; if (document.hidden || real > .5) slow = 0; else slow = fps < 27 ? slow + 1 : 0;
      if (q === 'auto' && slow >= 2 && cur !== 'low') { setQuality(cur === 'high' ? 'medium' : 'low'); slow = 0; }
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(t => { last = since = t; frame(t); $('#loading').classList.add('gone'); });
  Object.assign(window, { __game: { hero, world, walker, input, renderer, setQuality, camera, scene, jumpTo: (x: number, z: number, yaw?: number) => { walker.place(x, z); if (yaw !== undefined) { input.yaw = yaw; walker.heading = yaw + Math.PI; } snap = true; } } });
}

start().catch(e => { console.error(e); $('#loadtext').textContent = `Could not start: ${e?.message ?? e}. Please reload.`; });
