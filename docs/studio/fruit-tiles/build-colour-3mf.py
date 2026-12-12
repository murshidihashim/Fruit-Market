"""Full-colour print files: one 3MF per gemstone piece and one plate with all four.

    python3 -I docs/studio/fruit-tiles/build-colour-3mf.py <data.json from print-data.cjs> <outdir>

Needs trimesh, manifold3d, shapely, mapbox_earcut, opencv-python-headless, scipy, numpy. Sizes are millimetres.
Each piece is a set of closed parts that do not overlap, one colour each: the body, the white fruit mark and tag
outlines, the freshness tags (green Fresh, yellow Okay, orange Soft, pale green unripe with darker stripes) and the
dark numerals. Colours are 3MF base materials, which full-colour and multi-material slicers read as coloured parts.
"""
import base64
import json
import sys
import zipfile
from pathlib import Path

import cv2
import numpy as np
import trimesh
from shapely.geometry import Polygon
from shapely.ops import unary_union
from shapely.validation import make_valid

DATA, OUT = Path(sys.argv[1]), Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
SINK, TAG_UP, NUM_UP, BACK_IN, GAP = 1.2, 0.35, 0.7, 0.4, 4.0
# name, colour in the artwork, colour printed
CLASSES = [('fresh', '#7fdc9f', '#5fcf86'), ('okay', '#ffd84a', '#ffd23a'), ('soft', '#ff8a5c', '#ff7a45'),
           ('unripe', '#d9f2c4', '#cdeeb4'), ('stripe', '#3f9d52', '#3f9d52')]
WHITE, INK = '#f6f7fa', '#2b2438'


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)


def region(mask, to_xy):
    """A 0/1 image as one shapely shape in millimetres, with smoothed outlines."""
    big = cv2.GaussianBlur(cv2.resize(mask.astype(np.uint8) * 255, None, fx=4, fy=4, interpolation=cv2.INTER_LINEAR), (0, 0), 2.0)
    contours, tree = cv2.findContours((big > 127).astype(np.uint8), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
    polys = []
    for i, c in enumerate(contours):
        if tree[0][i][3] != -1 or len(c) < 3:
            continue
        holes, k = [], tree[0][i][2]
        while k != -1:
            h = [to_xy(p[0] / 4.0) for p in cv2.approxPolyDP(contours[k], 1.2, True)]
            if len(h) >= 3:
                holes.append(h)
            k = tree[0][k][0]
        shell = [to_xy(p[0] / 4.0) for p in cv2.approxPolyDP(c, 1.2, True)]
        if len(shell) >= 3:
            polys.append(make_valid(Polygon(shell, holes)))
    return unary_union(polys) if polys else Polygon()


def pieces_of(shape, least=0.03):
    return [g for g in getattr(shape, 'geoms', [shape]) if g.geom_type == 'Polygon' and g.area > least]


def prism(shape, z0, z1):
    parts = []
    for p in pieces_of(shape.buffer(-0.04).buffer(0.04)):  # drops slivers thinner than a printer can make
        m = trimesh.creation.extrude_polygon(p, z1 - z0)
        m.apply_translation([0, 0, z0])
        if m.is_volume:
            parts.append(m)
    return trimesh.boolean.union(parts, engine='manifold') if len(parts) > 1 else (parts[0] if parts else None)


def build(d):
    """Returns [(part name, colour, mesh)] for one piece, centred on the origin, front toward +z."""
    k, h, px = d['scale'], d['thick'] / 2, d['px']
    v = np.array(d['tris'], float).reshape(-1, 3) * [k, k, 1]
    body = trimesh.Trimesh(v, np.arange(len(v)).reshape(-1, 3), process=True)
    mm = d['size'] * k / px
    fx = lambda p: ((p[0] - px / 2) * mm, (px / 2 - p[1]) * mm)
    bx = lambda p: (-(p[0] - px / 2) * mm, (px / 2 - p[1]) * mm)
    img = cv2.imdecode(np.frombuffer(base64.b64decode(d['frontPng'].split(',')[1]), np.uint8), cv2.IMREAD_UNCHANGED)
    img = cv2.resize(img, (px, px), interpolation=cv2.INTER_AREA)
    colour, alpha = img[:, :, 2::-1].astype(float), img[:, :, 3]
    level = np.array(d['front']).reshape(px, px)
    whole = region(level >= 1, fx)                       # everything raised on the front
    ink = region(level == 2, fx).intersection(whole)     # numerals, pips and bars
    palette = np.array([rgb(c[1]) for c in CLASSES] + [rgb(WHITE), rgb(INK)])
    nearest = np.argmin(((colour[:, :, None, :] - palette[None, None]) ** 2).sum(-1), axis=2)
    taken, flat = ink, [('numerals', INK, ink, NUM_UP)]
    for i in (4, 0, 1, 2, 3):                            # stripes first, so they stay crisp on the unripe tag
        name, _, shade = CLASSES[i]
        shape = region((nearest == i) & (alpha > 128), fx).buffer(0.03).intersection(whole).difference(taken)
        if not shape.is_empty and shape.area > 0.05:
            flat.append((name, shade, shape, TAG_UP))
            taken = unary_union([taken, shape])
    flat.append(('white', WHITE, whole.difference(taken), TAG_UP))
    parts, cutter = [], prism(whole, h - SINK, h + 2.0)
    for name, shade, shape, up in flat:
        m = prism(shape, h - SINK, h + up)
        if m is not None:
            parts.append((name, shade, m))
    back = prism(region(np.array(d['back']).reshape(px, px) >= 1, bx), -h - 1.0, -h + BACK_IN)
    if back is not None:
        inlay = trimesh.boolean.intersection([body, back], engine='manifold')  # flush with the back facets
        if len(inlay.faces):
            parts.append(('back mark', WHITE, inlay))
            cutter = trimesh.boolean.union([cutter, back], engine='manifold')
    parts.insert(0, ('body', d['gem'], trimesh.boolean.difference([body, cutter], engine='manifold')))
    return parts


def write_3mf(path, placed):
    """placed: [(piece name, [(part, colour, mesh)], (dx, dy, dz))]. One build item per piece, parts as components."""
    shades = sorted({c for _, parts, _ in placed for _, c, _ in parts})
    x = ['<?xml version="1.0" encoding="UTF-8"?>',
         '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">',
         '<metadata name="Title">Fruit Market gemstone pieces</metadata>', '<resources>', '<basematerials id="1">']
    x += [f'<base name="{c}" displaycolor="{c.upper()}FF"/>' for c in shades] + ['</basematerials>']
    oid, items = 2, []
    for piece, parts, (dx, dy, dz) in placed:
        ids = []
        for name, shade, m in parts:
            x.append(f'<object id="{oid}" type="model" name="{piece} {name}" pid="1" pindex="{shades.index(shade)}"><mesh><vertices>')
            x += [f'<vertex x="{a:.4f}" y="{b:.4f}" z="{c:.4f}"/>' for a, b, c in m.vertices + [dx, dy, dz]]
            x.append('</vertices><triangles>')
            x += [f'<triangle v1="{a}" v2="{b}" v3="{c}"/>' for a, b, c in m.faces]
            x.append('</triangles></mesh></object>')
            ids.append(oid)
            oid += 1
        x.append(f'<object id="{oid}" type="model" name="{piece}"><components>' + ''.join(f'<component objectid="{i}"/>' for i in ids) + '</components></object>')
        items.append(oid)
        oid += 1
    x += ['</resources>', '<build>'] + [f'<item objectid="{i}"/>' for i in items] + ['</build>', '</model>']
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                   '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                   '<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>')
        z.writestr('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                   '<Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>')
        z.writestr('3D/3dmodel.model', '\n'.join(x))


plate, x0, preview = [], 0.0, []
for d in json.loads(DATA.read_text()):
    parts = build(d)
    lo = np.min([m.bounds[0] for _, _, m in parts], axis=0)
    hi = np.max([m.bounds[1] for _, _, m in parts], axis=0)
    name = f"{d['id']}-{d['n']}-sides"
    stand = (0.0, -lo[1], -lo[2])                        # resting on its back at z = 0
    write_3mf(OUT / f'{name}-colour.3mf', [(name, parts, stand)])
    plate.append((name, parts, (x0 - lo[0], -lo[1], -lo[2])))
    x0 += hi[0] - lo[0] + GAP
    closed = all(m.is_watertight and m.is_volume for _, _, m in parts)
    vol = sum(m.volume for _, _, m in parts)
    print(f"{name}-colour.3mf: {hi[0] - lo[0]:.2f} x {hi[1] - lo[1]:.2f} x {hi[2] - lo[2]:.2f} mm  parts {len(parts)} "
          f"({', '.join(n for n, _, _ in parts)})  all closed {closed}  volume {vol:.0f} mm3")
    preview.append({'name': name, 'parts': [{'c': c, 'v': np.round(m.vertices, 4).tolist(), 'f': m.faces.tolist()} for _, c, m in parts]})
write_3mf(OUT / 'all-four-plate-colour.3mf', plate)
(OUT / 'colour-preview.json').write_text(json.dumps(preview))
print('all-four-plate-colour.3mf: four pieces in a row')
