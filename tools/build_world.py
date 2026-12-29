"""Step 2: turn tools/cache/ into the small files the game loads from public/world/.

Coordinates in every output: metres from the village centre, x = east, z = south.
1 unit in the game is 1 real metre.
"""
import gzip, json, pickle
from pathlib import Path

import numpy as np
import shapely
from PIL import Image
from pyproj import Transformer
from scipy import ndimage as nd
from shapely.geometry import LineString, shape
from shapely.ops import unary_union
from rasterio.features import rasterize
from rasterio.transform import from_origin

from fetch_sources import CACHE, CRS, HALF, LAT0, LON0

R = 1500                               # half size of the world, metres
G = 5                                  # terrain grid spacing, metres
N = 2 * R // G + 1
OUT = Path(__file__).parent.parent / "public" / "world"
tr = Transformer.from_crs("EPSG:4326", CRS, always_xy=True)
to_local = lambda g: shapely.transform(g, tr.transform, interleaved=False)
load = lambda n: np.load(CACHE / f"{n}.npy").astype(np.float32)
rows = lambda n: pickle.load(open(CACHE / f"{n}.pkl", "rb"))
WORLD = shapely.box(-R, -R, R, R)
FULL1 = from_origin(-HALF, HALF, 1, 1)  # 1 m rasters


def sample(a, res, e, n, order=1):
    """Value of a north-up raster at local east/north positions (pixel centres)."""
    return nd.map_coordinates(a, [(HALF - n) / res - .5, (e + HALF) / res - .5], order=order, mode="nearest")


def burn(geoms, val=1):
    n = 2 * HALF
    return rasterize([(g, val) for g in geoms], out_shape=(n, n), transform=FULL1, dtype=np.uint8) if geoms else np.zeros((n, n), np.uint8)


def write(name, arr):
    data = gzip.compress(arr.tobytes(), 9, mtime=0)
    (OUT / name).write_bytes(data)
    print(f"  {name}: {len(data) / 1024:.0f} KB")


def lines(g):
    return [p for p in getattr(g, "geoms", [g]) if p.geom_type == "LineString" and p.length > 2]


OUT.mkdir(parents=True, exist_ok=True)

# ---------------------------------------------------------------- roads and rails
WIDTH = {"primary": 7.0, "secondary": 6.0, "tertiary": 5.5, "unclassified": 4.0, "residential": 3.5, "service": 3.5,
         "unknown": 3.0, "track": 3.0, "path": 1.6, "footway": 1.6}
ways = []
for r in rows("segment"):
    name = (r["names"] or {}).get("primary")
    if r["subtype"] == "rail":
        if name and "high-speed" in name:      # under construction, not on the ground yet
            continue
        kind, w = "rail", 3.4
    elif r["subtype"] == "road":
        kind, w = r["class"] or "unknown", WIDTH.get(r["class"], 3.0)
    else:
        continue
    for g in lines(to_local(shapely.from_wkb(r["geometry"])).intersection(WORLD)):
        ways.append(dict(kind=kind, w=w, name=name, g=g))
roads = [w for w in ways if w["kind"] != "rail"]
rails = [w for w in ways if w["kind"] == "rail"]
road_as_mapped = unary_union([w["g"].buffer(w["w"] / 2) for w in roads])      # decides which buildings exist, so house codes never move
OVER = json.load(open(Path(__file__).parent / "overrides.json"))
for f in OVER["roads"]:                          # each entry slides one stretch of road: east by an amount given at southings z, or south by an amount given at eastings x
    at, table = shapely.Point(f["near"][0], -f["near"][1]), sorted(f.get("shift_east") or f["shift_south"])
    w = min(roads, key=lambda w: w["g"].distance(at))
    w["w"] = f.get("width", w["w"])
    w["g"] = shapely.LineString([(e + float(np.interp(-n, *zip(*table), left=0, right=0)), n) if "shift_east" in f else (e, n - float(np.interp(e, *zip(*table), left=0, right=0))) for e, n in w["g"].segmentize(3).coords])
road_area = unary_union([w["g"].buffer(w["w"] / 2) for w in roads])
rail_area = unary_union([w["g"].buffer(3) for w in rails])
print("roads", len(roads), f"{sum(w['g'].length for w in roads) / 1000:.1f} km", "| rails", len(rails))

# ---------------------------------------------------------------- buildings
bh = np.maximum(load("bheight_n"), load("bheight_s"))
builds, on_road = [], 0
for r in rows("building"):
    g = to_local(shapely.from_wkb(r["geometry"]))
    for p in getattr(g, "geoms", [g]):
        if not WORLD.contains(p) or p.area < 6:
            continue
        p = shapely.geometry.polygon.orient(p.simplify(.15), 1)
        if road_as_mapped.contains(p.centroid) or rail_area.intersects(p.centroid):
            on_road += 1                        # detection sits on the carriageway: a vehicle or a map error
            continue
        builds.append(p)
tree = shapely.STRtree(builds)
drop = set()
for i, j in zip(*tree.query(builds, predicate="intersects")):   # the same house detected twice
    if i < j and builds[i].intersection(builds[j]).area > .5 * min(builds[i].area, builds[j].area):
        drop.add(int(i) if builds[i].area < builds[j].area else int(j))
builds = [b for i, b in enumerate(builds) if i not in drop]
measured, hs = 0, []
for p in builds:
    x0, y0, x1, y1 = p.bounds
    c = bh[int(HALF - y1):int(HALF - y0) + 1, int(x0 + HALF):int(x1 + HALF) + 1]
    c = c[c > 1.5]
    if c.size >= 4:
        measured += 1
        h = float(np.percentile(c, 75))
    else:
        h = 3.0
    hs.append(float(np.clip(h, 2.6, 16)))
print("buildings", len(builds), "| height measured", measured, "| dropped", on_road, "on roads,", len(drop), "duplicates",
      "| median height", np.median(hs))
built = burn(builds)

# ---------------------------------------------------------------- water, from satellite indices
gr, rd, bl, nir, sw = [load(k) for k in ("green", "red", "blue", "nir", "swir")]
mndwi, ndwi = (gr - sw) / (gr + sw + 1), (gr - nir) / (gr + nir + 1)
score = np.maximum(mndwi + .07, np.minimum(ndwi + .20, (900 - sw) / 2000))
b5 = nd.zoom(nd.uniform_filter(built.astype(np.float32), 5)[2::5, 2::5], 1, order=0)
score = np.where(nd.maximum_filter(b5, 3) > .25, -1, nd.gaussian_filter(score, .6))
mask = score > 0
lab, k = nd.label(mask, np.ones((3, 3)))
size = nd.sum(mask, lab, range(k + 1))
mask = size[lab] * 25 >= 700                    # ignore puddles and shadows under 700 m2
river = [g for g in (to_local(shapely.from_wkb(r["geometry"])) for r in rows("water")) if "Polygon" in g.geom_type]
if river:                                       # the railway bridge hides the river below it: close that gap
    r5 = rasterize([(g, 1) for g in river], out_shape=mask.shape, transform=from_origin(-HALF, HALF, 5, 5), dtype=np.uint8) > 0
    mask |= nd.binary_closing(np.pad(mask, 12, mode="edge"), nd.generate_binary_structure(2, 1), iterations=8)[12:-12, 12:-12] & r5
gx = np.arange(N) * G - R
E, Nn = np.meshgrid(gx, -gx.astype(float))      # row 0 = north edge (z = -R)
soft = nd.gaussian_filter(mask.astype(np.float32), .8)
wet = sample(soft, 5, E, Nn) > .45
print("water", f"{wet.sum() * G * G / 1e4:.1f} ha")

# ---------------------------------------------------------------- bare ground
chm = load("canopy")
dsm = load("dem")
chm10 = nd.uniform_filter(chm, 30)[5::10, 5::10]
bh10 = nd.uniform_filter(np.where(built, np.maximum(bh, 0), 0), 30)[5::10, 5::10]
dtm = dsm - .6 * chm10 - .8 * bh10              # the radar surface includes part of trees and roofs
dtm = nd.gaussian_filter(nd.percentile_filter(dtm, 35, 7), 2.5)
ground = np.clip(sample(dtm, 10, E, Nn), .8, None)

din = nd.distance_transform_edt(wet) * G        # metres inside water
dout = nd.distance_transform_edt(~wet) * G      # metres from water
wlab, wk = nd.label(nd.binary_dilation(wet, iterations=2))
level = np.zeros_like(ground)
low = nd.percentile_filter(ground, 15, 15)
wt = nd.gaussian_filter(wet.astype(np.float32), 14) + 1e-6
flow = nd.gaussian_filter(np.where(wet, low, 0), 14) / wt        # water level follows the land slowly
near = dout < 60
level[near] = np.maximum(flow[near] - 1.0, .3)
g0 = ground.copy()
ground = np.where(near, np.minimum(ground, level + .35 + np.maximum(dout - G, 0) * .16), ground)
ground = np.where(wet, level - .35 - np.minimum(din, 14) * .13, ground)

# roads and railway cross narrow water on a culvert bank, wide water on a bridge
def grid_mask(area):
    return rasterize([(area, 1)], out_shape=(N, N), transform=from_origin(-R - G / 2, R + G / 2, G, G), all_touched=True, dtype=np.uint8) > 0

out_ways, banks = [], []
for w in ways:
    n = max(2, int(np.ceil(w["g"].length / 5)) + 1)
    pts = np.array([w["g"].interpolate(t, normalized=True).coords[0][:2] for t in np.linspace(0, 1, n)])
    inwet = nd.map_coordinates(wet.astype(np.float32), [(R - pts[:, 1]) / G, (pts[:, 0] + R) / G], order=1) > .5
    runs, k = nd.label(inwet)
    bridge = np.zeros(n, bool)
    for q in range(1, k + 1):
        idx = np.where(runs == q)[0]
        if len(idx) * 5 >= 40:
            bridge[max(0, idx[0] - 3):idx[-1] + 4] = True
    lift = 1.6 if w["kind"] == "rail" else 0
    keep = [LineString(pts[a:b]) for a, b in
            [(s[0], s[-1] + 1) for s in np.split(np.arange(n), np.where(np.diff(bridge.astype(int)) != 0)[0] + 1) if not bridge[s[0]] and len(s) > 1]]
    banks += [(l, w["w"], lift) for l in keep]
    out_ways.append(dict(w, pts=pts, bridge=bridge, lift=lift))
bank_road = grid_mask(unary_union([l.buffer(w / 2 + 3) for l, w, f in banks if not f]))
bank_rail = grid_mask(unary_union([l.buffer(5) for l, w, f in banks if f]))
ground = np.where(bank_road, np.maximum(np.minimum(g0, np.where(near, g0, 1e9)), np.where(near, level + 1.1, 0)), ground)
g_rail = nd.gaussian_filter(np.maximum(g0, np.where(near, level + 1.3, 0)), 4) + 1.6
ground = np.where(bank_rail, g_rail, ground)
ways_json = []
for w in out_ways:
    p = w["pts"]
    s = lambda a: nd.map_coordinates(a, [(R - p[:, 1]) / G, (p[:, 0] + R) / G], order=1, mode="nearest")
    deck = None
    if w["bridge"].any():
        y = np.where(w["bridge"], 0, s(ground))
        good = ~w["bridge"]
        y = np.interp(np.arange(len(p)), np.where(good)[0], y[good]) if good.any() else s(g0) + 1.5
        y = np.where(w["bridge"], np.maximum(y, s(level) + 1.5), y)
        deck = [round(float(v), 2) if b else None for v, b in zip(y, w["bridge"])]
    d = dict(k=w["kind"], w=w["w"], p=[round(float(v), 1) for xy in p for v in (xy[0], -xy[1])])
    if w["name"]: d["n"] = w["name"]
    if deck: d["y"] = deck
    ways_json.append(d)
print("bridge spans", sum(1 for d in ways_json if "y" in d), "| ground", ground.min().round(2), "to", ground.max().round(2), "m")

# ---------------------------------------------------------------- trees, one per canopy peak
c = nd.gaussian_filter(chm, .8)
c += np.random.default_rng(3).random(c.shape, dtype=np.float32) * .01     # break ties: a flat crown is one tree, not many
c[built > 0] = 0
peaks = np.zeros(c.shape, bool)
for lo, hi, rad in [(3, 7, 2), (7, 12, 3), (12, 60, 4)]:
    yy, xx = np.mgrid[-rad:rad + 1, -rad:rad + 1]
    mx = nd.maximum_filter(c, footprint=xx ** 2 + yy ** 2 <= rad * rad + 1)
    peaks |= (c == mx) & (c >= lo) & (c < hi)
block = burn([road_area.buffer(.8), rail_area.buffer(3)]) | nd.binary_dilation(built, iterations=1)
ty, tx = np.where(peaks & (block == 0))
te, tn = tx + .5 - HALF, HALF - ty - .5
ok = (np.abs(te) < R - 5) & (np.abs(tn) < R - 5)
te, tn, th = te[ok], tn[ok], c[ty[ok], tx[ok]]
gi = lambda a: a[np.round((R - tn) / G).astype(int), np.round((te + R) / G).astype(int)]
dry = ~gi(wet)
te, tn, th = te[dry], tn[dry], th[dry]
order = np.lexsort((te, (tn + R) // 100, (te + R) // 100))
te, tn, th = te[order], tn[order], th[order]
cleared = [shapely.Polygon([(x, -z) for x, z in f["outline"]]) for f in OVER["cleared"]]      # photos show no tall trees or grass here
keep = ~np.logical_or.reduce([shapely.contains_xy(p, te, tn) for p in cleared])
te, tn, th = te[keep], tn[keep], th[keep]
seen = np.array([t for f in OVER["trees"] for t in f["at"]])                  # trees known from photos
te, tn, th = np.r_[te, seen[:, 0]], np.r_[tn, -seen[:, 1]], np.r_[th, seen[:, 2]]
print("trees", len(te), "| median height", np.median(th))
trees = np.zeros(len(te), dtype=[("x", "<i2"), ("z", "<i2"), ("h", "u1"), ("s", "u1")])
trees["x"], trees["z"] = np.round(te * 10), np.round(-tn * 10)
trees["h"] = np.clip(np.round(th * 8), 0, 255)
trees["s"] = np.random.default_rng(7).integers(0, 256, len(te))
trees["s"][-len(seen):] |= 64                    # photo trees are never drawn as palms

# ---------------------------------------------------------------- ground colour and grass
S = 1500                                        # 2 m per pixel
px = (np.arange(S) + .5) * 2 - R
PE, PN = np.meshgrid(px, -px)
rgb = np.stack([sample(nd.gaussian_filter(a, .5), 5, PE, PN, 3) for a in (rd, gr, bl)], -1)
rgb = np.clip(rgb / np.array([2300, 2150, 2050]), 0, 1) ** .62
ndvi5 = (nir - rd) / (nir + rd + 1)
ndvi = sample(ndvi5, 5, PE, PN)
shade = np.clip(sample(nd.gaussian_filter(chm, 1.5), 1, PE, PN) / 7, 0, 1)[..., None]
floor = np.array([.40, .37, .24])               # leaf litter and earth below orchards, hidden from the satellite
rgb = rgb * (1 - .62 * shade) + (floor * .75 + rgb * .35) * .62 * shade
yard = np.clip(sample(nd.gaussian_filter((built > 0).astype(np.float32), 5), 1, PE, PN) * 3, 0, 1)[..., None]
rgb = rgb * (1 - .6 * yard) + np.array([.62, .52, .40]) * .6 * yard
road2 = rasterize([(road_area, 1)], out_shape=(S, S), transform=from_origin(-R, R, 2, 2), dtype=np.uint8)
road2 = nd.gaussian_filter(road2.astype(np.float32), .6)[..., None]
rgb = rgb * (1 - road2) + np.array([.42, .41, .40]) * road2
wetp = nd.map_coordinates(nd.gaussian_filter(wet.astype(np.float32), 1), [(R - PN) / G, (PE + R) / G], order=1)[..., None]
rgb = rgb * (1 - .55 * wetp) + np.array([.30, .27, .18]) * .55 * wetp
Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8)).save(OUT / "ground.webp", quality=82, method=6)
print(f"  ground.webp: {(OUT / 'ground.webp').stat().st_size / 1024:.0f} KB")
grass = np.clip((sample(ndvi5, 5, E, Nn) - .28) / .35, 0, 1) * ~wet * ~(bank_road | bank_rail)
grass *= 1 - np.clip(sample(nd.gaussian_filter((built > 0).astype(np.float32), 3), 1, E, Nn) * 3, 0, 1)

grass *= ~np.logical_or.reduce([shapely.contains_xy(p.buffer(3), E, Nn) for p in cleared])

# ---------------------------------------------------------------- files
h16 = np.round(ground * 100 + 1000).astype(np.uint16)     # centimetres, +10 m offset
write("height.bin", np.diff(h16, axis=1, prepend=0).astype("<i2"))
surf = nd.binary_dilation(wet, iterations=3)
write("water.bin", np.where(surf, np.round(level * 100 + 1000), 0).astype("<u2"))
write("grass.bin", (grass * 255).astype(np.uint8))
write("trees.bin", trees)
blob = []
for p, h in zip(builds, hs):
    xy = np.array(p.exterior.coords)[:-1]
    blob += [len(xy), round(h * 10)] + [int(round(v * 10)) for e, n in xy for v in (e, -n)]
write("buildings.bin", np.array(blob, "<i2"))

fixes = OVER["villages"]
ring = lambda p: shapely.Polygon(list(zip(p[::2], [-v for v in p[1::2]])))
known = {n: ring(f["outline"]) for n, f in fixes.items() if "outline" in f}
vill = [dict(n=n, p=fixes[n]["outline"], ok=True) for n in known]
for f in json.load(open(CACHE / "villages.json")):
    n = {"Sarikhurd": "Sarikhurad"}.get(f["properties"]["NAME"], f["properties"]["NAME"])
    if n in known:
        continue
    g = to_local(shape(f["geometry"])).difference(unary_union(list(known.values())))
    for p in getattr(g, "geoms", [g]):
        p = p.simplify(3).intersection(shapely.box(-R - 200, -R - 200, R + 200, R + 200))
        for q in getattr(p, "geoms", [p]):
            if q.area > 1000:
                vill.append(dict(n=n, **({"at": fixes[n]["label"]} if "label" in fixes.get(n, {}) else {}), p=[round(v, 1) for e, m in q.exterior.coords for v in (e, -m)]))
places = []
for r in rows("place"):
    g = to_local(shapely.from_wkb(r["geometry"]))
    n = r["names"]["primary"]
    print("  place:", n, round(r["confidence"], 2), round(g.x), round(-g.y))
    if WORLD.contains(g) and r["confidence"] >= .5:
        places.append(dict(n=n, x=round(g.x, 1), z=round(-g.y, 1)))
json.dump(dict(half=R, grid=G, n=N, lat=LAT0, lon=LON0, treeCount=len(te), buildingCount=len(builds), ways=ways_json,
               villages=vill, places=places), open(OUT / "world.json", "w"), separators=(",", ":"), ensure_ascii=False)
print(f"  world.json: {(OUT / 'world.json').stat().st_size / 1024:.0f} KB")
