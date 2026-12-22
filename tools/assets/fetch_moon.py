"""Samples two very large Moon data sets over the network, so that nobody has to download 28 GB.

    SPACEMAN_RAW=/path/to/raw python tools/assets/fetch_moon.py [wac] [terrain]

wac       reads evenly spaced rows of the LROC WAC global mosaic (100 m per pixel, 6 GB) and averages them
          into moon_wac_6144.npy, used for crater sharpness in the Moon map.
terrain   reads a 42 km window around the Apollo 11 and Apollo 17 landing sites from the merged LOLA and
          Kaguya elevation model (59 m per pixel, 22 GB) into sldem_tranq.npy and sldem_taurus.npy.
"""
import concurrent.futures as futures
import os
import struct
import sys
import time
import urllib.request

import numpy as np

os.environ.setdefault('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR')
if os.environ.get('HTTPS_PROXY'):
    os.environ.setdefault('GDAL_HTTP_PROXY', os.environ['HTTPS_PROXY'])

import rasterio  # noqa: E402  (reads the settings above when it is imported)
from rasterio.windows import Window  # noqa: E402

RAW = os.environ.get('SPACEMAN_RAW', 'raw')
BUCKET = 'https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/'
WAC = BUCKET + 'Lunar_LRO_LROC-WAC_Mosaic_global_100m_June2013.tif'
TERRAIN = BUCKET + 'LolaKaguya_Topo/Lunar_LRO_LOLAKaguya_DEMmerge_60N60S_512ppd.tif'
MOON_RADIUS = 1737400
SITES = {'taurus': (20.1911, 30.7723), 'tranq': (0.6741, 23.4730)}
HALF_WIDTH = 21000  # metres


def read_range(url, first, last):
    """Bytes first to last (inclusive) of a file on the server."""
    for attempt in range(6):
        try:
            request = urllib.request.Request(url, headers={'Range': f'bytes={first}-{last}'})
            return urllib.request.urlopen(request, timeout=60).read()
        except OSError:
            time.sleep(1 + attempt)
    raise RuntimeError(f'could not read {url}')


def tiff_tags(url):
    """The first image directory of a classic TIFF or BigTIFF file."""
    head = read_range(url, 0, 15)
    order = '<' if head[:2] == b'II' else '>'
    big = struct.unpack(order + 'H', head[2:4])[0] == 43
    start = struct.unpack(order + ('Q' if big else 'I'), head[8:16] if big else head[4:8])[0]
    data = read_range(url, start, start + 4096)
    count = struct.unpack(order + ('Q' if big else 'H'), data[:8 if big else 2])[0]
    layout, size, offset = ('HHQQ', 20, 8) if big else ('HHII', 12, 2)
    entries = (struct.unpack_from(order + layout, data, offset + size * i) for i in range(count))
    return {tag: (kind, length, value) for tag, kind, length, value in entries}, order


def wac(width=6144, height=3072, rows_each=3):
    tags, order = tiff_tags(WAC)
    source_width, source_height, rows_per_strip = tags[256][2], tags[257][2], tags[278][2]
    kind, length, where = tags[273]
    size, code = {3: (2, 'u2'), 4: (4, 'u4'), 16: (8, 'u8')}[kind]
    strips = np.frombuffer(read_range(WAC, where, where + length * size - 1), order + code)
    edges = (np.arange(width + 1) * source_width / width).astype(int)

    def row(index):
        start = int(strips[index // rows_per_strip]) + (index % rows_per_strip) * source_width
        line = np.frombuffer(read_range(WAC, start, start + source_width - 1), 'u1').astype('f4')
        return np.add.reduceat(line, edges[:-1]) / np.diff(edges)

    step = source_height / height
    rows = [min(source_height - 1, int((j + (k + 0.5) / rows_each) * step)) for j in range(height) for k in range(rows_each)]
    out = np.zeros((len(rows), width), 'f4')
    with futures.ThreadPoolExecutor(32) as pool:
        for i, line in enumerate(pool.map(row, rows)):
            out[i] = line
            if i % 1000 == 0:
                print(f'row {i} of {len(rows)}', flush=True)
    np.save(os.path.join(RAW, 'moon_wac_6144.npy'), out.reshape(height, rows_each, width).mean(1).astype('f2'))


def terrain():
    with rasterio.open('/vsicurl/' + TERRAIN) as source:
        for name, (lat, lon) in SITES.items():
            row, column = source.index(MOON_RADIUS * np.radians(lon), MOON_RADIUS * np.radians(lat))
            tall = int(HALF_WIDTH / source.res[0])
            wide = int(tall / np.cos(np.radians(lat)))
            heights = source.read(1, window=Window(column - wide, row - tall, 2 * wide, 2 * tall))
            np.save(os.path.join(RAW, f'sldem_{name}.npy'), heights)
            print(name, heights.shape, heights.min(), heights.max())


if __name__ == '__main__':
    wanted = sys.argv[1:] or ['terrain', 'wac']
    for name in wanted:
        {'wac': wac, 'terrain': terrain}[name]()
