"""Shared pieces for the Dice Market's own card pictures (PLAN-173 events, the 12 Dice Market customers).

Same rules as kit.py and the rules 18 pictures: plain flat shapes, the game's colours, the game's own fruit icons.
Adds grape (PLAN-171 replaced blueberry): its two tones from src/ui/palette.ts and its icon from src/ui/fruitIcons.tsx,
drawn in the same 100-unit box scaled into 32.
"""
import os

import kit
from kit import *

GRP, GRP_D, GRP_L = '#763b96', '#562470', '#b48ccb'

_K = 0.32


def _grape_icon():
    g = ''.join(f'<circle cx="{x}" cy="{y}" r="15" fill="{c}" transform="scale({_K})"/>'
                for x, y, c in ((31, 40, GRP), (69, 40, GRP), (50, 40, GRP), (40, 63, GRP_D), (60, 63, GRP_D), (50, 84, GRP_D)))
    return (g + f'<ellipse cx="26" cy="35" rx="5" ry="4" fill="{PAPER}" transform="scale({_K})"/>'
            f'<path d="M47 26C46 18 48 11 53 5L57 7C52 12 51 18 52 26Z" fill="{INK}" transform="scale({_K})"/>'
            f'<path d="M53 15C62 3 82 4 88 12C78 23 62 23 53 15Z" fill="{INK}" transform="scale({_K})"/>')


kit.SHAPES.setdefault('grape:fresh', _grape_icon())

# The person helpers of the customer pictures (bust, head, eyes, hair, scarves). customers_c.py writes its pictures
# when imported, so only its helper section (everything before its first picture) is run here.
_src = open(os.path.join(HERE, 'customers_c.py')).read().split('\nART = {}')[0]
_people = {}
exec(compile(_src, 'customers_c.py (helpers)', 'exec'), _people)
for _k in ('R', 'C', 'E', 'P', 'S', 'G', 'tint', 'vlines', 'hlines', 'DISC', 'BODY', 'band', 'top', 'sleeves', 'vneck', 'tie',
           'head', 'dots', 'happy', 'grin', 'smile', 'glasses', 'moustache', 'bandana', 'long_hair', 'spikes', 'hijab', 'star',
           'leaf', 'bottle'):
    globals()[_k] = _people[_k]

# The event helpers (events.py only writes files when run as a script).
import events as ev  # noqa: E402


def grape(cx, base, w):
    """A grape bunch standing on `base`, centred on cx, about w wide (as events.berry places a blueberry)."""
    s = w / .74
    return fr('grape', ev.n(cx - .52 * s), ev.n(base - .99 * s), s)


# ---------- hair and faces for the 600 x 400 customer bust (head centre 300,196, radius 82) ----------

def hair_cap(fill, part=0):
    """Short hair over the crown, a little lower at the sides. part > 0 sweeps a fringe to the right."""
    return P(f'M216 190A84 84 0 01384 190C376 168 356 150 {330 + part} 144C300 160 254 156 216 190z', fill)


def hair_bun(fill, accent=None):
    return (C(300, 104, 30, fill) + hair_cap(fill)
            + (C(326, 96, 9, accent) + C(318, 88, 6, accent) if accent else ''))


def curls(fill, cy=150, k=11):
    """A crown of round curls."""
    import math as _m
    out = ''
    for i in range(k):
        a = _m.radians(-100 + 200 * i / (k - 1))
        out += C(round(300 + 86 * _m.sin(a), 1), round(cy + 30 - 72 * _m.cos(a), 1), 26, fill)
    return out


def brows(y=168, fill=INK):
    return S(f'M252 {y}q18-8 34 0M314 {y}q18-8 34 0', fill, 6)


def earrings(fill, y=236):
    return C(218, y, 8, fill) + C(382, y, 8, fill)
