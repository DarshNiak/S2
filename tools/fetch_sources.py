"""Step 1: download the open map data for the Sarikhurad area into tools/cache/.

Everything is clipped to the 3.4 km square around the village, so this is a few MB.
Run:  pip install -r tools/requirements.txt && python tools/fetch_sources.py
Then: python tools/build_world.py
"""
import json, os, pickle, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as pafs
import rasterio
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from rasterio.vrt import WarpedVRT

os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR")

LON0, LAT0 = 72.9503, 20.7932          # centre of the Census boundary of Sarikhurd (code 523015)
HALF = 1700                            # metres fetched each way (the game uses 1500)
CRS = f"+proj=aeqd +lat_0={LAT0} +lon_0={LON0} +datum=WGS84 +units=m +no_defs"   # true metres
CACHE = Path(__file__).parent / "cache"

OVERTURE = "2026-12-16.0"
S2 = "https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/43/Q/BD/2026/11/S2C_43QBD_20261122_0_L2A/"
CANOPY = "https://dataforgood-fb-data.s3.amazonaws.com/forests/v2/global/dinov3_global_chm_v2_ml3/chm/"
HEIGHTS = "https://storage.googleapis.com/open-buildings-temporal-data/v1/geotiffs/3be0c_2023_06_30/"
RASTERS = {   # name: (url, metres per pixel, resampling, band)
    "dem": ("https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N20_00_E072_00_DEM/Copernicus_DSM_COG_10_N20_00_E072_00_DEM.tif", 10, Resampling.cubic, 1),
    "worldcover": ("https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N18E072_Map.tif", 10, Resampling.nearest, 1),
    "blue": (S2 + "B02.tif", 5, Resampling.cubic, 1),
    "green": (S2 + "B03.tif", 5, Resampling.cubic, 1),
    "red": (S2 + "B04.tif", 5, Resampling.cubic, 1),
    "nir": (S2 + "B08.tif", 5, Resampling.cubic, 1),
    "swir": (S2 + "B11.tif", 5, Resampling.cubic, 1),
    "canopy": (CANOPY + "%s.tif", 1, Resampling.bilinear, 1),
    "bheight_n": (HEIGHTS + "tile_htemiR_glpU.tif", 1, Resampling.nearest, 2),
    "bheight_s": (HEIGHTS + "tile__iG-dyZ4H88.tif", 1, Resampling.nearest, 2),
}


def quadkey(lon, lat, z):
    import math
    n = 2 ** z
    x = int((lon + 180) / 360 * n)
    y = int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
    return "".join(str(((x >> i) & 1) + 2 * ((y >> i) & 1)) for i in range(z - 1, -1, -1))


def raster(item):
    name, (url, res, how, band) = item
    if "%s" in url:
        url = url % quadkey(LON0, LAT0, 10)
    n = int(2 * HALF / res)
    with rasterio.open(url) as src, WarpedVRT(src, crs=CRS, transform=from_origin(-HALF, HALF, res, res),
                                              width=n, height=n, resampling=how) as v:
        a = v.read(band)
    np.save(CACHE / f"{name}.npy", a)
    return f"{name}: {a.shape} {a.dtype} min {np.nanmin(a)} max {np.nanmax(a)}"


def overture(item):
    theme, typ = item
    d = 0.018
    b = (LON0 - d, LAT0 - d, LON0 + d, LAT0 + d)
    proxy = os.environ.get("HTTPS_PROXY")
    ca = os.environ.get("CURL_CA_BUNDLE") or os.environ.get("SSL_CERT_FILE")
    s3 = pafs.S3FileSystem(anonymous=True, region="us-west-2", **({"proxy_options": proxy} if proxy else {}),
                           **({"tls_ca_file_path": ca} if ca else {}))
    data = ds.dataset(f"overturemaps-us-west-2/release/{OVERTURE}/theme={theme}/type={typ}/", filesystem=s3)
    f = lambda k: pc.field("bbox", k)
    rows = data.to_table(filter=(f("xmin") < b[2]) & (f("xmax") > b[0]) & (f("ymin") < b[3]) & (f("ymax") > b[1])).to_pylist()
    pickle.dump(rows, open(CACHE / f"{typ}.pkl", "wb"))
    return f"overture {typ}: {len(rows)}"


def villages(_):
    from shapely.geometry import box, shape
    url = "https://raw.githubusercontent.com/datameet/indian_village_boundaries/master/gj/gj.geojson"
    data = json.load(urllib.request.urlopen(url))
    area = box(LON0 - .018, LAT0 - .018, LON0 + .018, LAT0 + .018)
    keep = [f for f in data["features"] if f["geometry"] and shape(f["geometry"]).intersects(area)]
    json.dump(keep, open(CACHE / "villages.json", "w"))
    return f"villages: {[f['properties']['NAME'] for f in keep]}"


if __name__ == "__main__":
    CACHE.mkdir(exist_ok=True)
    jobs = [(raster, i) for i in RASTERS.items()]
    jobs += [(overture, i) for i in [("buildings", "building"), ("transportation", "segment"), ("base", "water"),
                                     ("places", "place"), ("base", "infrastructure")]]
    jobs += [(villages, None)]
    with ThreadPoolExecutor(6) as ex:
        for msg in ex.map(lambda j: j[0](j[1]), jobs):
            print(msg, flush=True)
