"""The Dice Market's 20 further event pictures (PLAN-173), in the flat Market Ticket style (plain SVG, 600 by 384).

Same layers and the same rules as events.py: the event's own background with a quiet pattern; a big disc or burst;
the main objects, large, inside x 60 to 540 and y 42 to 342; two or three small details; a soft ground.

How an effect is shown, as on the first 20:
- a price customers pay is a paper tag with an arrow (two for $2); a price at the Wholesale Market is a tag tied to a
  crate, a pallet or a wholesale place (lorry, pump, toll, orchard);
- more or less fruit is a full or an emptier crate or lorry; half is a crate half full;
- a guest's order is that many pieces of the fruit, beside the guest, who is in the picture (guests borrow it).

Run from the repo root: python3 docs/studio/art-drafts/cards-18/dice_events.py
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dice_base import GRP, GRP_D, GRP_L, grape  # noqa: E402
from events import *  # noqa: E402,F403
from events import W, H, GROUND  # noqa: E402

ART = {}


def toque(cx, cy, r):
    """A chef's tall hat on a head of radius r centred on (cx, cy)."""
    k = r / 40
    return (rect(cx - 30 * k, cy - 58 * k, 60 * k, 30 * k, PAPER) + circ(cx - 22 * k, cy - 66 * k, 20 * k, PAPER)
            + circ(cx + 2 * k, cy - 76 * k, 24 * k, PAPER) + circ(cx + 24 * k, cy - 64 * k, 19 * k, PAPER)
            + rect(cx - 30 * k, cy - 36 * k, 60 * k, 8 * k, PALE))


def pallet(x, y, w):
    return rect(x, y, w, 10, KRAFT) + rect(x, y + 18, w, 8, KRAFT) + path(''.join(f'M{n(x + i * (w - 16) / 3)} {n(y + 10)}h16v8h-16Z' for i in range(4)), STONE)


def fruit_crate(x, y, w, h, fruit, k, size, wood=KRAFT, dark=STONE):
    """A crate with k pieces of one fruit showing over its top."""
    place = {'grape': grape, 'watermelon': melon, 'apple': apple, 'mango': mango}[fruit]
    step = w / max(k, 1)
    tops = ''.join(place(x + step * (i + .5), y + 12, size) for i in range(k))
    return tops + crate(x, y, w, h, wood, dark)


def trolley(x, base, k=1):
    """A supermarket trolley, about 150k wide, pushing right."""
    body = (path('M0 -120h140l-18 74H16Z', BLU_L, .35)
            + line('M-30 -138h22l10 18M0 -120h140l-18 74H16ZM4 -96h130M10 -72h118M38 -120l6 74M70 -120v74M102 -120l-6 74M16 -46l-4 20h120', SLATE, 5)
            + circ(18, -12, 12, INK) + circ(118, -12, 12, INK))
    return f'<g transform="translate({n(x)} {n(base)}) scale({k})">{body}</g>'


def palm(x, base, k=1):
    trunk = path(f'M{n(x - 10 * k)} {n(base)}C{n(x - 6 * k)} {n(base - 120 * k)} {n(x + 10 * k)} {n(base - 200 * k)} {n(x + 34 * k)} {n(base - 250 * k)}'
                 f'L{n(x + 48 * k)} {n(base - 244 * k)}C{n(x + 26 * k)} {n(base - 196 * k)} {n(x + 14 * k)} {n(base - 120 * k)} {n(x + 14 * k)} {n(base)}Z', KRAFT)
    tx, ty = x + 40 * k, base - 250 * k
    fronds = ''.join(rot(a, tx, ty, path(f'M{n(tx)} {n(ty)}c{n(30 * k)} {n(-30 * k)} {n(80 * k)} {n(-30 * k)} {n(110 * k)} {n(10 * k)}c{n(-40 * k)} {n(-14 * k)} {n(-80 * k)} {n(-8 * k)} {n(-110 * k)} {n(-10 * k)}Z', GRN if i % 2 else GRN_D))
                     for i, a in enumerate((-170, -130, -90, -50, -10, 30)))
    return trunk + fronds + circ(tx - 8 * k, ty + 8 * k, 9 * k, KRAFT) + circ(tx + 8 * k, ty + 10 * k, 9 * k, STONE)


def awning(y, h, a, b, step=60):
    """A scalloped stall awning across the top, stripes of a and b."""
    out = rect(0, y, W, h, a)
    out += path(''.join(f'M{x} {y}h{step / 2}v{h}h-{step / 2}Z' for x in range(step // 2, W, step)), b)
    out += path(''.join(f'M{x} {y + h}h{step / 2}v6a{step / 4} {step / 4} 0 0 1-{step / 2} 0Z' for x in range(0, W, step)), a)
    out += path(''.join(f'M{x} {y + h}h{step / 2}v6a{step / 4} {step / 4} 0 0 1-{step / 2} 0Z' for x in range(step // 2, W, step)), b)
    return out


# =============================================================== GRAPE

# ---------- Juice Stall Order: the juice stall wants 3 grapes, any ripe ----------
ART['juiceStall'] = (
    back(GRN) + dots([(x + (30 if (y // 50) % 2 else 0), y) for y in range(80, 300, 50) for x in range(24, 600, 60)], 4, PAPER, .2)
    + circ(300, 196, 150, GRN_L, .6)
    + awning(0, 40, PAPER, GRN_D)
    # the seller at the back of his stall, in a cap
    + bust(430, 168, 46, 'brown', ORANGE, 300, 'cap', RED)
    # the juice dispenser and the cups
    + rect(166, 120, 128, 150, PAPER, 18) + rect(176, 150, 108, 112, GRP, 12) + rect(176, 150, 108, 26, GRP_D, 12)
    + line('M196 168v80', PAPER, 6, .5) + rect(158, 108, 144, 18, SLATE, 9) + rect(286, 230, 26, 12, SLATE, 4) + rect(304, 236, 8, 18, SLATE)
    + path('M300 270h28l-4 34h-20Z', PAPER) + rect(302, 276, 24, 22, GRP, 2)
    + path('M342 270h28l-4 34h-20Z', PAPER) + rect(344, 282, 24, 16, GRP, 2) + line('M360 274l14-24', RED, 4)
    # the counter
    + rect(0, 300, W, 84, KRAFT) + rect(0, 300, W, 12, PALE) + path(''.join(f'M{x} 312h4v72h-4Z' for x in range(74, 600, 150)), STONE)
    # the order: three bunches
    + grape(110, 304, 64) + grape(170, 300, 60) + grape(468, 304, 64)
    + sparkle(96, 94, 12) + sparkle(540, 110, 9)
)

# ---------- Grape Wholesaler Sale: grapes cost $1 less at the Wholesale Market ----------
ART['grapeSale'] = (
    back(GRP) + path(''.join(f'M{x} 0h4v{GROUND}h-4Z' for x in range(16, 600, 24)), GRP_D, .45)
    + circ(300, 172, 150, GRP_L, .45)
    + ground(STONE, edge=SLATE, edge_op=.35)
    # the pallet of crates
    + pallet(150, 278, 300)
    + crate(160, 216, 136, 62, KRAFT, STONE) + crate(304, 216, 136, 62, KRAFT, STONE) + rect(160, 210, 280, 8, STONE)
    + fruit_crate(232, 148, 136, 62, 'grape', 3, 50)
    # the hand truck
    + line('M500 304V150l-18-16', SLATE, 8) + line('M470 304h60', SLATE, 8) + circ(500, 300, 18, INK) + circ(500, 300, 7, PAPER)
    # the sale tag tied to the top crate
    + line('M368 166Q398 140 410 98', PAPER, 3) + tag(396, 66, 120, 52, 'down', GRP)
    + sparkle(92, 80, 12) + sparkle(120, 196, 8)
)

# ---------- Grape Shortage: the lorry brings fewer grapes; customers pay $1 more ----------
ART['grapeShortage'] = (
    back(KRAFT) + circ(300, 172, 150, PALE)
    + path(f'M0 262C120 240 220 250 320 262S500 246 600 256V{GROUND}H0Z', STONE, .45) + ground(STONE, edge=SLATE, edge_op=.3)
    # the vine, bare and drooping
    + line('M60 60H540', SLATE, 6) + line('M80 60V304M520 60V304', SLATE, 8)
    + leaf(120, 66, .9, 110, STONE) + leaf(200, 66, .9, 70, LEAF) + leaf(400, 66, .9, 100, STONE) + leaf(476, 66, .9, 76, STONE)
    + line('M150 66q4 30-6 50M430 66q-4 26 4 44', SLATE, 4)
    # the nearly empty crate, one bunch left
    + grape(262, 230, 80) + crate(170, 222, 220, 82, KRAFT, STONE)
    + hangtag(120, 120, 60, 88, 'up', KRAFT, string=SLATE, from_y=66)
    + lorry(430, 304, .42) + rect(430, 230, 77, 10, PALE)
    + leaf(150, 296, .8, -20, STONE) + leaf(392, 300, .7, 200, STONE)
)

# ---------- Supermarket Grape Sale: customers pay $1 less for grapes ----------
punnets = ''.join(rect(x, y, 56, 30, PAPER, 6) + grape(x + 28, y + 10, 30)
                  for y in (86, 172) for x in (30, 96, 444, 510))
ART['grapeSupermarket'] = (
    back(BLU_L) + path(''.join(f'M0 {y}h600v3H0Z' for y in range(30, 300, 40)), PAPER, .35)
    + rect(18, 54, 152, 250, PAPER) + rect(430, 54, 152, 250, PAPER)
    + rect(18, 116, 152, 10, SLATE) + rect(18, 202, 152, 10, SLATE) + rect(430, 116, 152, 10, SLATE) + rect(430, 202, 152, 10, SLATE)
    + punnets + rect(18, 230, 152, 74, STONE, op=.4) + rect(430, 230, 152, 74, STONE, op=.4)
    + circ(300, 176, 140, PAPER, .55)
    + ground(PALE, edge=STONE, edge_op=.6) + path(''.join(f'M{x} {GROUND}l-30 80h4l30-80Z' for x in range(60, 600, 120)), STONE, .5)
    # the trolley with grapes in it
    + grape(242, 196, 66) + grape(300, 192, 70) + grape(352, 198, 62)
    + trolley(206, 318, 1.12)
    # the big sale tag hanging from the ceiling
    + hangtag(300, 30, 76, 96, 'down', BLU, fill=YEL, string=SLATE, from_y=0)
)

# =============================================================== WATERMELON

# ---------- Melon Clearance: more watermelons on the lorry, $1 less at the Wholesale Market ----------
heap = ''.join(melon(x, 164, 50) for x in (44, 92, 140)) + melon(68, 128, 48) + melon(116, 128, 48) + melon(92, 94, 44)
ART['melonClearance'] = (
    back(GRN) + skyline(GROUND - 30, GRN_D, 1.1, 2, .45) + circ(330, 172, 150, GRN_L, .55)
    + ground(KRAFT, edge=STONE, edge_op=.5)
    # the lorry, piled high
    + heap + lorry(20, 304, .78)
    # the pyramid on the pallet, with the tag
    + pallet(340, 282, 210)
    + ''.join(melon(x, 284, 70) for x in (376, 444, 512)) + melon(410, 228, 70) + melon(478, 228, 70) + melon(444, 172, 70)
    + line('M492 178Q520 150 520 120', PAPER, 3) + tag(450, 74, 118, 50, 'down', GRN)
)

# ---------- Picnic Cancelled: rain in the park; customers pay $1 less for watermelons ----------
drops = ''.join(f'M{x} {y}l-8 22' for x in range(20, 620, 44) for y in range(30 + (x % 3) * 18, 300, 86))
mat = 'M96 300L170 226H470L544 300Z'
ART['picnicCancelled'] = (
    back(SLATE) + line(drops, BLU_L, 4, .6)
    + cloud(150, 70, .9, STONE) + cloud(420, 56, 1.1, PALE, .9)
    + circ(300, 200, 140, BLU_L, .25)
    + ground(GRN_D) + path(f'M0 {GROUND}h600v10H0Z', GRN, .6)
    + ell(120, 344, 56, 10, BLU_L, .55) + ell(480, 356, 70, 12, BLU_L, .55)
    # the picnic mat and what was left on it
    + path(mat, RED) + path(''.join(f'M{n(170 + i * 60)} 226h30l{n(6 + i * 2)} 74h-30Z' for i in range(5)), PAPER, .85)
    + path('M133 263H507v14H120Z', PAPER, .5)
    + melon(240, 286, 110) + melon(340, 290, 74)
    # the basket, shut, with the tag
    + rect(390, 230, 106, 64, KRAFT, 8) + path('M396 244h94M396 262h94M396 280h94', STONE) + line('M408 232q35-50 70 0', KRAFT, 8)
    + line('M462 216Q500 190 506 158', PAPER, 3) + tag(472, 112, 104, 46, 'down', SLATE)
)

# ---------- Poor Melon Harvest: half the watermelons arrive; customers pay $1 more ----------
cracks = 'M40 330l30 14 20-10M150 352l26-8 18 16M420 330l-20 18 26 10M520 346l30-10M300 356l20 10 24-6'
ART['poorMelonHarvest'] = (
    back(YEL) + circ(470, 96, 74, YEL_L) + sun(470, 96, 54)
    + circ(250, 196, 140, YEL_L, .5)
    + ground(KRAFT, edge=STONE, edge_op=.5) + line(cracks, STONE, 4)
    # the vine: dry leaves and one small melon
    + line('M70 300q40-30 90-10t90-16', GRN_D, 5) + leaf(96, 286, .8, -60, STONE) + leaf(150, 290, .8, -120, LEAF) + leaf(206, 280, .8, -70, STONE)
    + melon(240, 300, 56)
    # the crate: half full, half empty
    + melon(330, 238, 70) + melon(396, 238, 70) + crate(290, 228, 240, 76, KRAFT, STONE)
    + path('M410 228h120v8H410Z', STONE)
    + hangtag(150, 70, 62, 92, 'up', YEL_D, string=KRAFT, from_y=0)
)

# ---------- Melon Freight Costs: watermelons cost $1 more at the Wholesale Market ----------
ART['melonFreight'] = (
    back(RED) + path(''.join(f'M{x} 0l-40 {GROUND}h12l40-{GROUND}Z' for x in range(40, 700, 70)), RED_D, .3)
    + circ(380, 172, 150, RED_L, .4)
    + ground(SLATE, edge=INK, edge_op=.3) + path(f'M0 {GROUND + 30}h600v6H0Z', PAPER, .4)
    # the canopy over the pumps
    + rect(30, 26, 540, 30, PAPER) + rect(30, 50, 540, 10, YEL)
    # the pump and its hose
    + rect(64, 116, 92, 188, YEL) + rect(64, 116, 92, 18, YEL_D) + rect(78, 140, 64, 40, PAPER, 4) + line('M88 154h44M88 168h28', INK, 5)
    + rect(84, 196, 52, 26, INK, 4) + line('M156 210c40 0 50 30 56 64', INK, 8) + rect(198, 266, 32, 18, SLATE, 5)
    + hangtag(110, 228, 56, 70, 'up', RED, from_y=0)
    # the lorry with its melons, filling up
    + melon(312, 164, 50) + melon(360, 164, 50) + melon(408, 164, 50) + melon(336, 128, 48) + melon(384, 128, 48)
    + lorry(286, 304, .78)
)

# =============================================================== APPLE

# ---------- Pie Stall Order: the pie stall wants 2 apples, any ripe ----------
pie = lambda cx, base, w: (ell(cx, base - 4, w / 2, w * .1, KRAFT) + path(f'M{n(cx - w / 2)} {n(base - 4)}a{n(w / 2)} {n(w * .3)} 0 0 1 {n(w)} 0Z', YEL_D)
                           + line(''.join(f'M{n(cx + d * w)} {n(base - 6)}l{n(w * .08)} {n(-w * .2)}M{n(cx + d * w)} {n(base - 6)}l{n(-w * .08)} {n(-w * .2)}' for d in (-.28, -.1, .1, .28)), KRAFT, max(3, w * .035)))
ART['pieStall'] = (
    back(ORANGE) + dots([(x + (30 if (y // 50) % 2 else 0), y) for y in range(70, 300, 50) for x in range(24, 600, 60)], 4, PAPER, .22)
    + circ(320, 190, 150, YEL_L, .45)
    + awning(0, 40, RED, PAPER)
    # the pie lady
    + bust(160, 160, 50, 'light', PAPER, 300, 'bun', SLATE)
    + path('M118 300V246q0-14 14-14h56q14 0 14 14v54Z', RED_L)
    # the glass box of pies
    + rect(280, 168, 236, 132, SLATE) + rect(288, 176, 220, 116, BLU_L, op=.4) + rect(288, 232, 220, 6, SLATE)
    + pie(340, 230, 80) + pie(452, 230, 80) + pie(340, 290, 80) + pie(452, 290, 80)
    + line('M300 190l20-12M300 208l36-22', PAPER, 4, .7)
    # the counter
    + rect(0, 300, W, 84, KRAFT) + rect(0, 300, W, 12, PALE) + path(''.join(f'M{x} 312h4v72h-4Z' for x in range(74, 600, 150)), STONE)
    # the order: two apples, and one pie for show
    + apple(96, 304, 66) + apple(160, 304, 60) + pie(236, 304, 92)
)

# ---------- Apple Wholesaler Sale: apples cost $1 less at the Wholesale Market ----------
ART['appleSale'] = (
    back(RED) + path(''.join(f'M{x} 0h4v{GROUND}h-4Z' for x in range(16, 600, 24)), RED_D, .4)
    + circ(300, 172, 150, RED_L, .4)
    + ground(STONE, edge=SLATE, edge_op=.35)
    # the forklift lifting a pallet of apples
    + rect(96, 186, 120, 92, YEL) + path('M110 186V96h80l26 90Z', YEL_D) + path('M122 110h56l18 64h-74Z', BLU_L, .6)
    + rect(86, 270, 150, 18, YEL_D) + circ(122, 290, 24, INK) + circ(122, 290, 9, PAPER) + circ(206, 292, 20, INK) + circ(206, 292, 8, PAPER)
    + rect(226, 70, 12, 220, SLATE) + rect(238, 210, 170, 10, SLATE) + rect(238, 280, 120, 8, SLATE)
    + fruit_crate(244, 138, 150, 64, 'apple', 3, 50) + pallet(240, 200, 158)
    # more crates waiting
    + fruit_crate(424, 236, 132, 68, 'apple', 3, 44)
    + line('M496 236Q520 200 520 170', PAPER, 3) + tag(456, 116, 118, 52, 'down', RED)
)

# ---------- Apple Imports: a ship of apples; more on the lorry, customers pay $1 less ----------
waves = ''.join(f'M{x} {y}q15-10 30 0t30 0' for x in range(0, 600, 120) for y in (262, 286))
ART['appleImports'] = (
    back(BLU_L) + cloud(110, 60, .6, PAPER, .9) + cloud(500, 80, .5, PAPER, .9)
    + circ(300, 150, 130, PAPER, .45)
    + rect(0, 210, W, GROUND - 210, BLU) + line(waves, BLU_L, 4, .7)
    # the ship with its containers
    + '<g transform="translate(0 34)">' + rect(214, 92, 50, 50, PAPER) + rect(222, 102, 34, 12, BLU_D) + rect(232, 60, 16, 32, RED)
    + rect(270, 112, 66, 40, RED) + rect(340, 112, 66, 40, GRN) + rect(410, 112, 66, 40, YEL) + rect(270, 72, 66, 40, BLU_D) + rect(340, 72, 66, 40, ORANGE)
    + line(''.join(f'M{x} 118v28' for x in list(range(284, 336, 12)) + list(range(354, 406, 12)) + list(range(424, 476, 12))), PAPER, 3, .35)
    + path('M140 152H520L496 210H164Z', INK) + rect(140, 152, 380, 12, RED) + '</g>'
    # the quay: crates of apples coming off
    + ground(STONE, edge=SLATE, edge_op=.35) + rect(0, GROUND, W, 10, PALE)
    + fruit_crate(420, 252, 150, 52, 'apple', 3, 44) + fruit_crate(300, 262, 110, 42, 'apple', 2, 40)
    + tag(40, 236, 120, 52, 'down', BLU)
)

# ---------- Apple Freight Costs: apples cost $1 more at the Wholesale Market ----------
ART['appleFreight'] = (
    back(BLU) + circ(320, 170, 150, BLU_L, .55) + skyline(GROUND - 40, BLU_D, 1, 5, .6)
    + ground(SLATE, edge=INK, edge_op=.3) + path(''.join(f'M{x} {GROUND + 34}h40v6h-40Z' for x in range(0, 600, 90)), PAPER, .6)
    # the toll plaza
    + rect(0, 30, W, 34, PAPER) + rect(0, 58, W, 10, GRN)
    + rect(380, 140, 90, 164, PAPER) + rect(392, 154, 66, 52, BLU_L) + rect(380, 140, 90, 12, GRN)
    + rect(470, 220, 18, 84, YEL) + rot(0, 470, 228, path('M470 220h130v14H470Z', RED) + path(''.join(f'M{x} 220h18v14h-18Z' for x in (488, 524, 560)), PAPER))
    + circ(414, 236, 10, RED) + circ(438, 236, 10, GRN, .3)
    + hangtag(426, 86, 60, 80, 'up', BLU, string=SLATE, from_y=64)
    # the lorry with apples, waiting at the barrier
    + apple(64, 164, 44) + apple(108, 164, 44) + apple(152, 164, 44) + apple(86, 128, 42) + apple(130, 128, 42)
    + lorry(40, 304, .78)
)

# =============================================================== MANGO

# ---------- Hotel Dessert Order: the hotel's pastry chef wants 2 mangoes ----------
ART['hotelDessert'] = (
    back(BLU) + path(''.join(f'M{x} 0h40v{GROUND + 14}h-40Z' for x in range(20, 600, 80)), BLU_D, .3)
    + circ(220, 176, 140, BLU_L)
    # the pastry chef
    + bust(440, 176, 50, 'tan', PAPER, 304, 'short', INK) + toque(440, 176, 50)
    + path('M412 238h56l-28 22Z', RED) + dots([(424, 262), (424, 282), (456, 262), (456, 282)], 4, STONE)
    # the marble counter
    + rect(0, 290, W, 94, PAPER) + rect(0, 290, W, 12, PALE) + line('M40 330l60 20M300 320l50 30M470 340l60 10', STONE, 3, .7)
    # the dessert: mango pudding in a glass, and the two mangoes
    + path('M196 160h88l-14 100h-60Z', PAPER) + path('M200 186h80l-10 70h-60Z', YEL) + path('M204 214h72l-6 42h-60Z', YEL_D)
    + ell(240, 186, 40, 8, YEL_L) + rect(232, 260, 16, 20, PAPER) + ell(240, 284, 34, 8, PAPER)
    + leaf(240, 176, .7, -60, LEAF) + circ(254, 172, 7, RED)
    + mango(110, 296, 92) + mango(330, 296, 84)
    + sparkle(92, 100, 12) + sparkle(330, 120, 9) + sparkle(560, 96, 10)
)

# ---------- Mango Grower Sale: mangoes cost $1 less at the Wholesale Market (Days 2 to 5) ----------
canopy = (circ(220, 120, 90, GRN_D) + circ(320, 96, 96, GRN_D) + circ(410, 130, 80, GRN_D) + circ(160, 170, 60, GRN_D) + circ(470, 180, 56, GRN_D)
          + circ(300, 80, 60, GRN, .5) + circ(200, 110, 44, GRN, .5))
ART['mangoSale'] = (
    back(BLU_L) + circ(300, 160, 160, PAPER, .45) + path(f'M0 250C120 226 240 236 330 246S520 230 600 240V{GROUND}H0Z', GRN_L)
    + ground(GRN, edge=GRN_D, edge_op=.3)
    # the orchard tree, heavy with fruit
    + path('M286 304C292 250 290 210 280 170H330C320 210 318 250 326 304Z', KRAFT) + line('M300 190l-40-40M312 184l36-36', KRAFT, 12)
    + canopy
    + mango(230, 150, 40) + mango(300, 120, 42, 'unripe') + mango(370, 140, 40) + mango(190, 200, 38, 'unripe') + mango(440, 190, 38) + mango(330, 70, 36)
    # the grower's crates at the foot of the tree, and the tag
    + fruit_crate(96, 244, 136, 60, 'mango', 3, 46) + fruit_crate(400, 244, 136, 60, 'mango', 3, 46)
    + line('M470 244Q500 222 504 200', PAPER, 3) + tag(454, 152, 112, 50, 'down', GRN)
    + line('M24 304L56 150M54 304L86 150M50 180h30M44 210h30M38 240h30M32 270h30', KRAFT, 6)
)

# ---------- Mango Demand Slump: customers pay $2 less for mangoes (from Day 3) ----------
broken = lambda cx, cy, s, fill: heart(cx, cy, s, fill) + line(f'M{n(cx)} {n(cy - s * .4)}l{n(-s * .3)} {n(s * .4)}l{n(s * .4)} {n(s * .3)}l{n(-s * .2)} {n(s * .5)}', BLU_D, max(3, s * .2))
ART['mangoSlump'] = (
    back(BLU_D)
    + ''.join(heart(x, y, 6, BLU_L, .25) for x, y in [(40, 60), (128, 34), (250, 40), (540, 250), (70, 200), (560, 60), (36, 290), (300, 268)])
    + circ(190, 170, 132, BLU, .8)
    + rect(0, GROUND, W, 80, INK, op=.3) + rect(0, GROUND, W, 5, PAPER, op=.25)
    + rect(180, 272, 20, 26, STONE) + rect(136, 292, 108, 12, PALE, 6) + ell(190, 272, 104, 11, PALE)
    + mango(190, 270, 150)
    + tag(70, 96, 128, 54, 'down2', BLU_D)
    # the phone: the chart falls, the likes break
    + rot(-6, 440, 200,
          rect(378, 66, 124, 228, INK, 18) + rect(388, 84, 104, 174, PAPER, 5) + circ(440, 276, 8, SLATE)
          + line('M398 110L430 140L452 128L482 220', RED, 6) + path('M472 222l14 4 2-16Z', RED)
          + line('M398 236h76M398 248h46', STONE, 5)
          + rect(364, 232, 26, 62, SKINS['light'][0], 13) + rect(392, 236, 122, 96, SKINS['light'][0], 26)
          + rect(492, 204, 24, 20, SKINS['light'][0], 10) + rect(492, 230, 24, 20, SKINS['light'][0], 10) + rect(492, 256, 24, 20, SKINS['light'][0], 10)
          + path('M402 384V330h92v54Z', BLU) + rect(398, 318, 100, 16, PAPER, 6))
    + broken(320, 160, 14, PINK) + broken(548, 120, 10, PINK) + broken(300, 232, 9, BLU_L)
)

# ---------- Mango Export Rush: half the mangoes fly abroad (Days 2 to 5) ----------
ART['mangoExport'] = (
    back(BLU_L) + cloud(120, 70, .7, PAPER, .9) + cloud(470, 50, .5, PAPER, .8)
    + circ(380, 150, 140, PAPER, .45)
    # the cargo plane climbing away
    + rot(-14, 400, 120,
          path('M250 110h230q46 0 56 20t-56 20H250Z', PAPER) + path('M480 110q46 0 56 20h-36q-8-12-20-20Z', BLU_D)
          + path('M262 110l-36-56h30l44 56Z', YEL) + path('M340 136h96l-50 60h-24Z', STONE) + path('M268 130h40l-10 14h-30Z', STONE)
          + mango(376, 142, 28) + mango(408, 142, 28) + mango(440, 142, 28))
    + line('M120 240q60-20 160-60', PAPER, 4, .6)
    + ground(STONE, edge=SLATE, edge_op=.35) + path(''.join(f'M{x} {GROUND + 30}h50v6h-50Z' for x in range(20, 600, 100)), PAPER, .6)
    # the market's crate: half full, half empty
    + mango(120, 246, 66) + mango(186, 246, 66) + crate(82, 236, 260, 68, KRAFT, STONE)
    + path('M232 236h110v8H232Z', STONE)
    + crate(372, 254, 150, 50, PALE, STONE)
)

# =============================================================== WHOLE MARKET

# ---------- Quiet Market: one walk-in fewer; a slow morning, nobody about ----------
ART['quietMarket'] = (
    back(PALE) + circ(300, 172, 150, PAPER)
    + skyline(GROUND - 70, STONE, .9, 3, .5)
    # two stalls, shutters half down
    + rect(40, 90, 200, 214, KRAFT) + rect(40, 90, 200, 110, STONE) + path(''.join(f'M40 {y}h200v4H40Z' for y in range(100, 200, 14)), SLATE, .5)
    + rect(360, 90, 200, 214, KRAFT) + rect(360, 90, 200, 140, STONE) + path(''.join(f'M360 {y}h200v4H360Z' for y in range(100, 230, 14)), SLATE, .5)
    + crate(60, 238, 80, 52, PALE, STONE) + crate(400, 250, 100, 40, PALE, STONE)
    + ground(STONE, edge=SLATE, edge_op=.3)
    # the cat asleep on the counter, the broom, leaves blowing
    + line('M324 292q18-2 18-20', ORANGE, 10)
    + path('M224 300a56 42 0 0 1 112 0Z', ORANGE) + line('M282 262v14M302 264v14M318 272v12', RED_D, 4, .5)
    + path('M220 262l2-24 18 12ZM252 250l18-12 2 24Z', ORANGE) + circ(246, 276, 25, ORANGE)
    + line('M233 276q5 5 10 0M249 276q5 5 10 0', INK, 3) + path('M243 284h6l-3 4Z', PINK)
    + line('M266 236q6-8 12 0M282 222q6-8 12 0', SLATE, 3, .7)
    + line('M560 140L540 304', KRAFT, 6) + path('M526 300l28 4-6 30-34-6Z', YEL_D)
    + leaf(150, 120, 1, 30, LEAF) + leaf(420, 60, .9, -20, GRN) + leaf(500, 180, .8, 60, LEAF) + leaf(90, 330, .9, 10, GRN)
    + line('M120 140q30-10 60 0M410 84q30-10 60 0', PAPER, 3, .8)
)

# ---------- Wholesale Market Sale: every die costs $1 less at the Wholesale Market ----------
ART['wholesaleSale'] = (
    back(GRN) + path(''.join(f'M{x} 0h4v{GROUND}h-4Z' for x in range(16, 600, 24)), GRN_D, .35)
    + rect(0, 0, W, 40, SLATE) + path(''.join(f'M{x} 0h30v40h-30Z' for x in range(0, 600, 60)), INK, .25)
    + circ(300, 190, 150, GRN_L, .5)
    + bunting(20, 52, 580, 52, 30, [YEL, PAPER, YEL, PAPER, YEL, PAPER, YEL, PAPER, YEL, PAPER, YEL, PAPER], 30, PAPER)
    + ground(STONE, edge=SLATE, edge_op=.35)
    # one crate of each fruit
    + fruit_crate(40, 236, 120, 68, 'grape', 3, 40) + fruit_crate(170, 236, 120, 68, 'watermelon', 2, 56)
    + fruit_crate(310, 236, 120, 68, 'apple', 3, 40) + fruit_crate(440, 236, 120, 68, 'mango', 3, 40)
    # the big tag
    + hangtag(300, 96, 84, 108, 'down', GRN, fill=YEL, string=PAPER, from_y=52)
    + sparkle(150, 130, 12) + sparkle(460, 128, 10)
)

# ---------- Resort Fruit Platter: the resort's chef wants a grape, a watermelon and a mango ----------
ART['resortPlatter'] = (
    back(BLU_L) + circ(460, 90, 56, YEL_L) + circ(460, 90, 40, YEL)
    + rect(0, 196, W, 50, BLU) + line(''.join(f'M{x} 214q15-8 30 0' for x in range(20, 600, 90)), BLU_L, 4, .7)
    + ground(YEL_L) + rect(0, 246, W, GROUND - 246, YEL_L)
    + palm(64, 304, .9)
    # the resort chef
    + bust(190, 170, 48, 'deep', PAPER, 304, 'short', INK) + toque(190, 170, 48)
    + path('M162 230h56l-28 22Z', ORANGE)
    # the buffet table and the platter
    + rect(240, 262, 340, 16, PAPER) + path('M248 278h324v26H248Z', PALE)
    + ell(410, 260, 150, 22, PAPER) + ell(410, 256, 136, 14, PALE)
    + grape(320, 262, 70) + melon(410, 264, 100) + mango(500, 262, 76)
    + leaf(256, 250, .9, -10, GRN) + leaf(540, 250, .9, 190, GRN)
    + sparkle(300, 120, 12) + sparkle(560, 180, 9)
)

# ---------- Restaurant Fruit Order: the restaurant wants an apple and a mango ----------
ART['restaurantOrder'] = (
    back(RED_D) + path(''.join(f'M{x} 0h30v{GROUND}h-30Z' for x in range(0, 600, 60)), RED, .35)
    + circ(250, 176, 140, RED_L, .35)
    # the lamps and the picture on the wall
    + line('M120 0v40M380 0v40', INK, 3) + path('M96 40h48l12 26H84Z', YEL) + path('M356 40h48l12 26h-72Z', YEL)
    + rect(170, 70, 110, 84, YEL_D) + rect(180, 80, 90, 64, BLU_L) + path('M180 144l30-34 24 22 14-12 22 24Z', GRN)
    # the waiter with the tray
    + bust(450, 170, 48, 'light', INK, 304, 'side', INK)
    + path('M422 222h56l-28 52Z', PAPER) + path('M434 224l16 10 16-10-16 10Z', RED) + path('M436 222l14 10 14-10v12l-14-6-14 6Z', RED)
    + rect(508, 230, 22, 44, SKINS['light'][0], 11)
    + ell(528, 232, 58, 9, SLATE) + apple(508, 228, 40) + mango(550, 228, 38)
    # the table set for two
    + rect(0, 262, W, 42, PAPER) + path('M0 304h600v80H0Z', PALE) + path(''.join(f'M{x} 304l-18 80h4l18-80Z' for x in range(80, 600, 160)), STONE, .5)
    + ell(150, 270, 56, 10, PAPER) + ell(150, 268, 42, 6, PALE) + apple(150, 268, 50)
    + ell(320, 270, 56, 10, PAPER) + ell(320, 268, 42, 6, PALE) + mango(320, 268, 46)
    + rect(232, 214, 10, 48, PAPER) + path('M237 214c-8-10-4-18 0-24 4 6 8 14 0 24Z', YEL)
    + sparkle(560, 100, 10)
)

ORDER = ['juiceStall', 'grapeSale', 'grapeShortage', 'grapeSupermarket',
         'melonClearance', 'picnicCancelled', 'poorMelonHarvest', 'melonFreight',
         'pieStall', 'appleSale', 'appleImports', 'appleFreight',
         'hotelDessert', 'mangoSale', 'mangoSlump', 'mangoExport',
         'quietMarket', 'wholesaleSale', 'resortPlatter', 'restaurantOrder']

if __name__ == '__main__':
    assert sorted(ORDER) == sorted(ART), 'every new event once'
    for key in ORDER:
        save('event-' + key, svg(W, H, ART[key]))
    print(len(ORDER), 'event pictures written')
