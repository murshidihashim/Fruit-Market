"""Step 2 of the print build: one solid, printable STL per gemstone piece, and one plate with all four.

    python3 -I docs/studio/fruit-tiles/build-print.py <data.json from print-data.cjs> <outdir>

Needs trimesh, manifold3d, shapely, mapbox_earcut, opencv-python-headless, scipy, numpy. Sizes are millimetres.
Front: fruit mark and number tags raised 0.35, numerals raised 0.7. Back: fruit mark cut 0.4 deep, so the back stays flat.
Every part is joined into a single closed solid (no overlapping shells).
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np
import trimesh
from shapely.geometry import Polygon
from shapely.validation import make_valid

DATA, OUT = Path(sys.argv[1]), Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
RAISE = {1: 0.35, 2: 0.7}
SINK = 1.2      # how far raised parts reach into the body before joining
CUT = 0.4       # depth of the mark on the back
GAP = 4.0       # space between pieces on the plate


def outlines(mask, to_xy):
    """Smooth outlines of a 0/1 image as shapely polygons (with holes), in millimetres."""
    big = cv2.resize(mask.astype(np.uint8) * 255, None, fx=4, fy=4, interpolation=cv2.INTER_LINEAR)
    big = cv2.GaussianBlur(big, (0, 0), 2.0)
    contours, tree = cv2.findContours((big > 127).astype(np.uint8), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
    polys = []
    if tree is None:
        return polys
    for i, c in enumerate(contours):
        if tree[0][i][3] != -1 or len(c) < 3:
            continue
        holes, k = [], tree[0][i][2]
        while k != -1:
            if len(contours[k]) >= 3:
                holes.append([to_xy(p[0] / 4.0) for p in cv2.approxPolyDP(contours[k], 1.2, True)])
            k = tree[0][k][0]
        shell = [to_xy(p[0] / 4.0) for p in cv2.approxPolyDP(c, 1.2, True)]
        if len(shell) < 3:
            continue
        p = make_valid(Polygon(shell, [h for h in holes if len(h) >= 3]))
        for g in getattr(p, 'geoms', [p]):
            if g.geom_type == 'Polygon' and g.area > 0.03:
                polys.append(g)
    return polys


def slab(polys, z0, z1):
    parts = []
    for p in polys:
        m = trimesh.creation.extrude_polygon(p, z1 - z0)
        m.apply_translation([0, 0, z0])
        parts.append(m)
    return parts


def build(d):
    k, h, px = d['scale'], d['thick'] / 2, d['px']
    v = np.array(d['tris'], float).reshape(-1, 3) * [k, k, 1]
    body = trimesh.Trimesh(v, np.arange(len(v)).reshape(-1, 3), process=True)
    assert body.is_watertight, 'body is not closed'
    mm = d['size'] * k / px
    front = np.array(d['front']).reshape(px, px)
    back = np.array(d['back']).reshape(px, px)
    fx = lambda p: ((p[0] - px / 2) * mm, (px / 2 - p[1]) * mm)
    bx = lambda p: (-(p[0] - px / 2) * mm, (px / 2 - p[1]) * mm)  # the back is seen mirrored
    add = slab(outlines(front >= 1, fx), h - SINK, h + RAISE[1]) + slab(outlines(front == 2, fx), h - SINK, h + RAISE[2])
    solid = trimesh.boolean.union([body] + add, engine='manifold')
    cut = slab(outlines(back >= 1, bx), -h - 1.0, -h + CUT)
    if cut:
        solid = trimesh.boolean.difference([solid, trimesh.boolean.union(cut, engine='manifold')], engine='manifold')
    solid.merge_vertices()
    return solid


plate, x, report = [], 0.0, []
for d in json.loads(DATA.read_text()):
    m = build(d)
    lo, hi = m.bounds
    name = f"{d['id']}-{d['n']}-sides.stl"
    m.export(OUT / name)
    report.append(f"{name}: width {hi[0] - lo[0]:.2f}  height {hi[1] - lo[1]:.2f}  thick {hi[2] - lo[2]:.2f} mm  volume {m.volume:.0f} mm3  "
                  f"triangles {len(m.faces)}  closed {m.is_watertight}  one solid {m.body_count == 1}  valid volume {m.is_volume}")
    p = m.copy()
    p.apply_translation([x - lo[0], -lo[1], -lo[2]])  # back face on the plate, pieces in a row
    plate.append(p)
    x += hi[0] - lo[0] + GAP
all4 = trimesh.util.concatenate(plate)
all4.export(OUT / 'all-four-plate.stl')
lo, hi = all4.bounds
report.append(f"all-four-plate.stl: {hi[0] - lo[0]:.1f} x {hi[1] - lo[1]:.1f} x {hi[2] - lo[2]:.2f} mm, four separate solids {all4.body_count == 4}")
print('\n'.join(report))
