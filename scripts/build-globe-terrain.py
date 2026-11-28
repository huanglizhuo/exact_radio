"""Build the shared land tint atlas from NASA Blue Marble Next Generation.

Input: bmng.jpg from the basemap-data 2.0.0 wheel (NASA imagery).
Run with Python, numpy and opencv-python: python scripts/build-globe-terrain.py bmng.jpg
"""
import json
import math
from pathlib import Path
import sys

import cv2
import numpy as np


def contours(mask):
    # Share the outer row/column with the next tile. Short spherical segments
    # keep long edges on their parallel as the camera approaches the horizon.
    rings = []
    for y in range(0, 180, 45):
        for x in range(0, 360, 45):
            tile = mask[y:y + 46, x:x + 46].astype(np.uint8)
            paths, _ = cv2.findContours(tile, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
            for path in paths:
                if cv2.contourArea(path) < 2:
                    continue
                points = cv2.approxPolyDP(path, 0.65, True).reshape(-1, 2)
                if len(points) < 3:
                    continue
                ring = []
                for i, start in enumerate(points):
                    delta = points[(i + 1) % len(points)] - start
                    segments = max(1, math.ceil(np.linalg.norm(delta) / 5))
                    for j in range(segments):
                        px, py = start + delta * (j / segments)
                        ring.extend([round((x + px - 180) * 100), round((90 - y - py) * 100)])
                rings.append(ring)
    return rings


def main(source):
    image = cv2.imread(str(source))
    if image is None:
        raise ValueError(f"Cannot read {source}")
    b, g, r = cv2.split(cv2.resize(image, (720, 360), interpolation=cv2.INTER_AREA).astype('float32'))
    land = ((b <= r + 5) | ((b > 135) & (r > 135))).astype('float32')

    def smooth(values):
        # Extend the nearest coastal colors under the coastline clip instead of
        # letting dark ocean pixels create a dark band around every landmass.
        return cv2.GaussianBlur(cv2.resize(values, (361, 181), interpolation=cv2.INTER_AREA), (0, 0), 1.05)

    weight = smooth(land)
    r, g, b = [smooth(v * land) / np.maximum(weight, 0.001) for v in (r, g, b)]
    dry = r + 2.4 * (r - g)
    layers = [
        ('woodland', '#72945e', '#718958', dry < 66),
        ('forest', '#598253', '#58764f', dry < 38),
        ('grassland', '#9da168', '#969562', dry > 83),
        ('steppe', '#aca46f', '#a59b6c', dry > 112),
        ('dryland', '#bbaa78', '#b2a274', dry > 145),
        ('sand', '#cbb586', '#c0ac80', dry > 184),
        ('paleSand', '#d6c398', '#cbb88e', dry > 228),
        ('rock', '#a6ab91', '#99a18c', (b > 92) & (r - b < 47)),
        ('tundra', '#c4c9af', '#b4c1ae', (b > 135) & (r - b < 36)),
        ('ice', '#e2ebdf', '#d5e4df', (b > 177) & (r - b < 29)),
    ]
    data = {'source': 'NASA Blue Marble Next Generation, basemap-data 2.0.0',
            'layers': [{'name': name, 'light': light, 'dark': dark, 'rings': contours(mask & (weight > .045))}
                       for name, light, dark, mask in layers]}
    output = Path(__file__).resolve().parents[1] / 'airwave/assets/globe-terrain.json'
    output.write_text(json.dumps(data, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    main(sys.argv[1])
