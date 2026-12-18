"""The Dice Market's own 12 customers (cards 37 to 48), drawn to the pattern of example_customer.py and customers_c.py.

Until now each borrowed a portrait of one of the 36 (DICE_PORTRAIT in src/ui/deckArt.ts). Each now has a face and a
place of their own, chosen so no two of the 48 share a trade or a setting:

    37 Coach Aiman       football pitch          43 Driver Gopal      lorry cab on the highway
    38 Busker Bala       five-foot way at night  44 Teacher Hana      kindergarten class
    39 Trader Chong      wholesale market        45 Captain Ismail    airport gate (a pilot; Ahmad is the sea captain)
    40 Chef Dayang       hawker kitchen, wok     46 Pastry Joyce      patisserie counter
    41 Nurse Esther      clinic                  47 Kamal the Tailor  men's tailor (Siti sews dresses)
    42 Farmer Faizal     grape vines             48 Auntie Leela      her front door: kolam and mango-leaf thoranam

Layers, back to front: wall or sky with a quiet pattern and the pale disc; two or three things of the place at the
sides; a soft floor; the person (head centre 300,196, radius 82, as every customer); one thing in front that is theirs.
The fruit in a picture is only ever what that customer's card asks for.

Run from the repo root: python3 docs/studio/art-drafts/cards-18/dice_customers.py
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dice_base import *  # noqa: E402,F403

ART = {}


def floor(fill=STONE, edge=SLATE, y=326):
    return R(0, y, 600, 400 - y, fill) + R(0, y, 600, 6, edge, op='.45')


def cap_dome(fill, light, y=172):
    """A round cap crown sitting on the head, its rim at y."""
    return P(f'M214 {y}A86 86 0 01386 {y}z', fill) + S(f'M240 {y - 34}a66 60 0 0140-44', light, 8, op='.8')


# ---------------------------------------------------------------- 37 Coach Aiman: the school football pitch
skin, shade = SKINS['tan']
mow = ''.join(R(x, 250, 60, 150, GRN_L, op='.35') for x in range(0, 600, 120))
net = (vlines(range(40, 180, 18), 108, 300, PAPER, 2, '.55') + hlines(range(124, 300, 18), 32, 180, PAPER, 2, '.55'))
ART['customer-aiman'] = f'''
{tint(BLU_L, '.5')}{R(0, 250, 600, 150, GRN_L, op='.75')}{mow}
{DISC}
<!-- the goal -->
{net}{R(20, 96, 12, 214, PAPER)}{R(180, 96, 12, 214, PAPER)}{R(20, 96, 172, 12, PAPER)}
{S('M32 300l40 26M180 300l-20 26', PAPER, 3, op='.6')}
<!-- the floodlight and the cones -->
{R(536, 70, 10, 256, SLATE)}{R(502, 26, 78, 52, INK, rx=6)}
{''.join(C(x, y, 8, YEL_L) for x in (518, 541, 564) for y in (42, 62))}
{P('M470 326l18-48 18 48z', ORANGE)}{R(480, 300, 16, 6, PAPER)}{P('M508 326l14-36 14 36z', ORANGE)}{R(516, 306, 12, 5, PAPER)}
<!-- the touchline -->
{R(0, 326, 600, 74, GRN)}{R(0, 326, 600, 6, PAPER, op='.8')}{R(0, 350, 600, 50, GRN_D, op='.25')}
<!-- Aiman: red cap, blue tracksuit with white stripes, whistle on a cord -->
{top(BLU)}{S('M170 306v94M430 306v94', PAPER, 10)}{S('M188 306v94M412 306v94', PAPER, 4)}
{P('M256 274l44 40 44-40z', BLU_D)}{S('M300 312v88', BLU_D, 5)}
{head(skin, shade)}
{P('M222 196c0-26 10-40 20-44 4 18 0 34-6 52zM378 196c0-26-10-40-20-44-4 18 0 34 6 52z', INK)}
{cap_dome(RED, RED_L, 174)}{P('M344 166h82q12 0 12 11t-12 11h-82z', RED_D)}{C(300, 92, 9, RED_D)}
{dots()}{brows(166)}{grin()}
{S('M262 280q38 60 76 0', YEL, 4)}{R(306, 326, 34, 18, SLATE, rx=9)}{C(310, 335, 12, SLATE)}{C(310, 335, 4, INK)}
<!-- his clipboard: tonight's team -->
{G(R(0, 0, 118, 150, KRAFT, rx=8) + R(10, 18, 98, 124, PAPER) + R(34, -8, 50, 22, SLATE, rx=6)
   + S('M26 46l14 14M40 46l-14 14M26 92l14 14M40 92l-14 14', RED, 5)
   + C(84, 54, 8, BLU) + C(84, 100, 8, BLU) + C(62, 126, 8, BLU)
   + S('M44 64q20 20 34 28', INK, 3, op='.6') + P('M78 92l2-12-10 6z', INK), 'translate(70 276) rotate(-10)')}
{fr('apple', 476, 334, 58)}'''

# ---------------------------------------------------------------- 38 Busker Bala: the five-foot way at night
skin, shade = SKINS['deep']
arches = ''.join(P(f'M{x} 326V120a60 60 0 01120 0v206z', BLU_D) for x in (-60, 120, 300, 480))
ART['customer-bala'] = f'''
{R(0, 0, 600, 400, BLU)}{arches}{hlines((34,), 0, 600, BLU_L, 4, '.35')}
{''.join(C(x, 300, 5, BLU_L, op='.4') for x in range(30, 600, 60))}
{C(300, 196, 172, BLU_L, op='.55')}
<!-- the street lamp and the moon over the road -->
{C(80, 60, 24, YEL_L)}{C(90, 52, 22, BLU)}
{R(530, 60, 10, 266, INK)}{P('M506 62h58l-10 36h-38z', INK)}{P('M514 98h42l-6 18h-30z', YEL)}
{P('M514 116h42l50 210H464z', YEL_L, op='.16')}
<!-- the pavement -->
{floor(KRAFT, STONE)}{vlines((60, 180, 420, 540), 334, 400, STONE, 3, '.6')}
<!-- Bala: curly hair, big moustache, green shirt with white dots -->
{top(GRN)}{''.join(C(x, y, 5, PAPER, op='.75') for x in range(160, 460, 34) for y in (318, 352, 386) if 140 < x < 470)}
{P('M262 276l38 34 38-34z', GRN_D)}
{curls(INK, 152, 11)}{head(skin, shade)}
{C(214, 196, 14, shade)}{C(386, 196, 14, shade)}
{dots(270, 330, 188)}{brows(164)}
{moustache(4)}{S('M282 246q18 10 36 0', INK, 5)}
<!-- the guitar he is playing -->
{G(R(-6, -170, 22, 190, INK, rx=4) + R(-12, -206, 34, 44, INK, rx=8)
   + ''.join(C(x, y, 4, STONE) for x in (-16, 26) for y in (-196, -182, -168))
   + C(0, 48, 72, ORANGE) + C(0, -20, 54, ORANGE) + C(0, 48, 60, ORANGE) + C(14, 52, 58, RED, op='.25')
   + C(0, 10, 22, INK) + R(-30, 74, 60, 12, INK, rx=4)
   + S('M-6 -166V80M0 -166V80M6 -166V80', PAPER, 1.5, op='.8'), 'translate(392 318) rotate(38)')}
{R(320, 300, 46, 34, skin, rx=17)}{R(470, 196, 26, 40, skin, rx=13)}
<!-- the open case, and what the evening brought -->
{P('M40 400l20-74h150l20 74z', INK)}{P('M56 400l14-56h130l14 56z', RED)}
{fr('grape', 72, 346, 44)}{fr('watermelon', 118, 352, 48)}
{''.join(C(x, y, 10, YEL_D) + C(x, y, 7, YEL) for x, y in ((180, 384), (196, 372), (168, 366)))}
<!-- two notes -->
{C(160, 136, 10, PAPER)}{S('M168 134V96l20 8', PAPER, 5)}{C(470, 140, 9, PAPER, op='.8')}{S('M477 138V106', PAPER, 4, op='.8')}'''

# ---------------------------------------------------------------- 39 Trader Chong: the wholesale market at dawn
skin, shade = SKINS['light']
ribs = vlines(range(12, 600, 24), 0, 326, SLATE, 4, '.12')


def _crate_row(x, y, w, h):
    return (R(x, y, w, h, KRAFT) + R(x, y, 10, h, STONE) + R(x + w - 10, y, 10, h, STONE)
            + R(x + 10, y + h / 3 - 2, w - 20, 4, STONE) + R(x + 10, y + 2 * h / 3 - 2, w - 20, 4, STONE))


ART['customer-chong'] = f'''
{tint(STONE, '.55')}{ribs}{R(0, 0, 600, 26, SLATE, op='.5')}
{DISC}
<!-- crates stacked to the roof, the top ones open -->
{_crate_row(14, 254, 160, 72)}{_crate_row(24, 182, 140, 72)}
{fr('watermelon', 30, 136, 56)}{fr('watermelon', 82, 134, 56)}{fr('apple', 128, 140, 44)}{_crate_row(24, 176, 140, 10)}
<!-- the hanging scale -->
{S('M490 0V60', INK, 4)}{C(490, 98, 40, PAPER)}<circle cx="490" cy="98" r="40" fill="none" stroke="{INK}" stroke-width="6"/>
{S('M490 98l22-18', RED, 5)}{C(490, 98, 6, INK)}{''.join(S(f'M{490 + 30 * math.sin(math.radians(a)):.1f} {98 - 30 * math.cos(math.radians(a)):.1f}l{6 * math.sin(math.radians(a)):.1f} {-6 * math.cos(math.radians(a)):.1f}', INK, 3) for a in range(-120, 121, 40))}
{S('M490 138v26M490 164l-48 48M490 164l48 48', INK, 3)}{P('M434 212h112q-8 26-56 26t-56-26z', SLATE)}
{fr('watermelon', 450, 166, 50)}{fr('apple', 494, 172, 40)}
<!-- the concrete floor -->
{floor(STONE, SLATE)}{''.join(S(f'M{x} 340l30 0', SLATE, 3, op='.25') for x in (40, 200, 380, 520))}
<!-- Chong: crew cut, white singlet, striped towel over one shoulder, pen behind his ear -->
{top(skin)}{P('M200 400V316c0-24 14-42 38-42h12c10 36 90 36 100 0h12c24 0 38 18 38 42v84z', PAPER)}
{S('M236 278c4 40 8 80 4 122M364 278c-4 40-8 80-4 122', PALE, 4)}
{head(skin, shade)}
{P('M218 192A82 82 0 01382 192C376 168 352 152 300 150S224 168 218 192z', INK)}
{S('M246 128l-4-10M276 118l-2-10M306 116v-10M336 120l3-10M362 132l6-9', INK, 6)}
{G(R(-4, -40, 9, 66, BLU) + P('M-4 26h9l-4 10z', INK), 'translate(386 188) rotate(18)')}
{dots()}{brows(168)}{grin(226, 29)}
{P('M352 280c24-14 64-14 84 4l14 116h-62l-14-90z', BLU_L)}{P('M352 280c24-14 64-14 84 4l-14 18c-20-12-48-12-62 0z', BLU)}
{S('M420 330l10 64M404 334l8 62', BLU, 6)}
<!-- his calculator -->
{G(R(0, 0, 96, 130, SLATE, rx=10) + R(10, 12, 76, 30, GRN_L) + S('M20 27h40', GRN_D, 6)
   + ''.join(R(10 + 20 * i, 52 + 19 * j, 16, 14, PAPER if (i, j) != (3, 3) else ORANGE, rx=3) for i in range(4) for j in range(4)),
   'translate(78 286) rotate(-8)')}'''

# ---------------------------------------------------------------- 40 Chef Dayang: the hawker kitchen
skin, shade = SKINS['light']
tiles = vlines(range(0, 600, 40), 0, 326, PAPER, 3, '.8') + hlines(range(0, 326, 40), 0, 600, PAPER, 3, '.8')


def _flame(x, base, k):
    return G(P('M0 0c-30 0-34-30-18-52 2 14 10 18 14 10-6-20 4-40 18-50-2 18 12 26 14 44 4-10 10-14 12-20 10 26 2 68-40 68z', RED)
             + P('M2 0c-16 0-20-16-10-30 4 8 8 8 10 2-2-12 4-22 12-28 0 12 8 18 8 30 4-4 6-8 8-10 4 18-6 36-28 36z', YEL),
             f'translate({x} {base}) scale({k})')


ART['customer-dayang'] = f'''
{tint(GRN_L, '.38')}{tiles}
{DISC}
<!-- the wok on the fire, steam rising -->
{R(18, 262, 172, 64, INK)}{R(30, 274, 148, 10, SLATE)}
{_flame(72, 262, 1)}{_flame(116, 266, .8)}{_flame(150, 264, .7)}
{P('M14 222h192q-8 40-96 40t-96-40z', INK)}{S('M206 222l38-10', INK, 10)}{S('M44 230q60 20 132 0', SLATE, 4, op='.6')}
{S('M70 190q-12-20 4-40t0-40M120 184q-12-20 4-40t0-40M164 190q-12-20 4-40', PAPER, 7, op='.85')}
<!-- the rail of ladles and the sauce shelf -->
{R(420, 34, 164, 10, SLATE, rx=5)}
{''.join(S(f'M{x} 44v74', SLATE, 5) + C(x, 124, 13, SLATE) for x in (446, 486, 526, 566))}
{R(420, 214, 168, 10, KRAFT)}{bottle(430, 214, 30, 50, RED)}{bottle(470, 214, 30, 62, INK)}{bottle(510, 214, 30, 46, ORANGE)}{bottle(550, 214, 30, 56, GRN)}
<!-- the counter -->
{floor(PALE, STONE)}{R(0, 326, 600, 10, PAPER)}
<!-- Dayang: red tudung, white jacket with two rows of buttons -->
{top(PAPER)}{''.join(C(x, y, 6, KRAFT) for x in (198, 402) for y in (318, 350, 382))}
{hijab(RED, RED_D, RED_L, skin)}{happy(272, 328, 204)}{grin(236, 26)}
<!-- her plate for the counter: watermelon and a bunch of grapes -->
{E(470, 372, 106, 24, PAPER)}{E(470, 368, 90, 16, PALE)}
{fr('watermelon', 392, 300, 74)}{fr('watermelon', 450, 304, 70)}{fr('grape', 512, 306, 62)}'''

# ---------------------------------------------------------------- 41 Nurse Esther: the clinic
skin, shade = SKINS['brown']
ART['customer-esther'] = f'''
{tint(BLU_L, '.28')}{hlines((236,), 0, 600, PAPER, 10)}{R(0, 240, 600, 86, BLU_L, op='.35')}
{DISC}
<!-- the red cross over the door -->
{R(40, 32, 108, 108, PAPER, rx=12)}{R(80, 46, 28, 80, RED)}{R(54, 72, 80, 28, RED)}
<!-- the drip stand -->
{S('M120 160v166', SLATE, 6)}{S('M92 326h56', SLATE, 6)}{S('M96 160h48', SLATE, 5)}
{R(124, 166, 40, 60, PAPER, rx=10)}{R(128, 194, 32, 28, BLU_L, rx=6)}{S('M144 226v40q0 20-20 30', BLU_L, 3)}
<!-- the cabinet of medicine -->
{R(440, 84, 140, 160, PAPER)}{R(440, 84, 140, 160, STONE, op='.25')}{R(448, 92, 124, 70, PALE)}{R(448, 168, 124, 68, PALE)}
{R(458, 112, 22, 50, ORANGE, rx=4)}{R(486, 124, 22, 38, PAPER, rx=4)}{R(486, 118, 22, 8, RED, rx=2)}{R(514, 106, 22, 56, GRN_L, rx=4)}{R(542, 122, 22, 40, YEL, rx=4)}
{R(458, 196, 50, 40, PAPER, rx=4)}{R(476, 206, 14, 22, RED)}{R(472, 210, 22, 14, RED)}{R(516, 204, 48, 32, BLU_L, rx=4)}
<!-- the floor -->
{floor(PALE, STONE)}
<!-- Esther: hair in a bun, white uniform with blue collar, stethoscope, a watch pinned on -->
{top(PAPER)}{P('M246 274h108l-30 34h-48z', BLU)}{S('M300 308v92', STONE, 3)}
{hair_bun(INK)}{head(skin, shade)}
{P('M218 190A84 84 0 01382 190C372 160 342 146 300 150C262 146 230 164 218 190z', INK)}
{P('M240 118h120l-10 28H250z', PAPER)}{R(292, 122, 16, 18, RED)}{R(286, 128, 28, 6, RED)}
{dots()}{smile()}
{S('M240 278c-20 40-8 80 20 90M360 278c20 40 8 80-20 90', INK, 6)}{C(260, 370, 12, SLATE)}{C(340, 370, 8, SLATE)}
{C(400, 318, 16, KRAFT)}{C(400, 318, 11, PAPER)}{S('M400 318v-6M400 318l5 3', INK, 3)}
<!-- the bedside tray: an apple, another apple and a mango -->
{R(20, 352, 176, 14, SLATE, rx=7)}{fr('apple', 26, 296, 58)}{fr('apple', 78, 300, 54)}{fr('mango', 130, 290, 64)}'''

# ---------------------------------------------------------------- 42 Farmer Faizal: under the grape vines
skin, shade = SKINS['tan']


def _vine(x):
    return (R(x - 6, 60, 12, 266, KRAFT) + leaf(x - 44, 74, -10, 40, GRN) + leaf(x + 4, 68, 20, 40, GRN_D)
            + fr('grape', x - 30, 82, 56) + fr('grape', x + 4, 96, 46))


ART['customer-faizal'] = f'''
{tint(YEL_L, '.55')}{C(96, 84, 40, YEL)}
{P('M0 250C120 214 240 220 330 240S520 226 600 236V400H0z', GRN_L)}
{DISC}
{S('M0 64H600', KRAFT, 6)}{S('M0 64q100 18 200 0t200 0 200 0', GRN_D, 4, op='.6')}
{_vine(70)}{_vine(530)}{leaf(150, 70, 30, 36, GRN)}{leaf(420, 66, 150, 36, GRN)}
<!-- the earth between the rows -->
{floor(KRAFT, STONE)}{''.join(S(f'M{x} 340l-24 60', STONE, 4, op='.5') for x in (60, 160, 440, 540))}
<!-- Faizal: terendak hat, red checked shirt, towel round his neck -->
{top(RED)}{vlines((170, 210, 250, 350, 390, 430), 290, 400, RED_D, 6, '.6')}{hlines((320, 360), 140, 460, RED_D, 6, '.6')}
{P('M256 274l44 30 44-30z', RED_D)}
{head(skin, shade)}
{P('M226 276c10 26 30 40 74 40s64-14 74-40z', PAPER)}{S('M240 290q60 30 120 0', PALE, 4)}
{P('M160 170L300 84 440 170q-140 18-280 0z', KRAFT)}{P('M160 170q140 18 280 0q-140 30-280 0z', STONE)}
{S('M200 158L300 98M250 164L300 98M350 164L300 98M400 158L300 98', STONE, 3, op='.7')}
{S('M232 178q-6 50 24 82M368 178q6 50-24 82', KRAFT, 3)}
{dots(270, 330, 198)}{grin(232, 26)}
<!-- his basket of four bunches -->
{P('M352 400l14-88h184l14 88z', KRAFT)}{hlines((330, 352, 374), 364, 552, STONE, 4)}{vlines((392, 424, 456, 488, 520), 312, 400, STONE, 3, '.6')}
{fr('grape', 366, 260, 60)}{fr('grape', 412, 250, 62)}{fr('grape', 462, 256, 60)}{fr('grape', 504, 264, 56)}
{R(352, 304, 212, 14, STONE, rx=7)}'''

# ---------------------------------------------------------------- 43 Driver Gopal: at the wheel on the highway
skin, shade = SKINS['deep']
ART['customer-gopal'] = f'''
{tint(BLU_L, '.55')}{C(470, 70, 30, PAPER, op='.8')}{C(500, 70, 22, PAPER, op='.8')}{C(130, 52, 20, PAPER, op='.7')}{C(156, 52, 26, PAPER, op='.7')}
{P('M0 236C90 208 170 214 260 230S460 206 600 228V270H0z', GRN_L)}
{R(0, 262, 600, 64, SLATE)}{S('M40 296h50M170 296h50M380 296h50M510 296h50', PAPER, 6)}
{DISC}
<!-- the road sign and the wing mirror -->
{R(80, 120, 10, 146, SLATE)}{R(24, 64, 122, 70, GRN, rx=8)}<rect x="30" y="70" width="110" height="58" rx="5" fill="none" stroke="{PAPER}" stroke-width="3"/>
{S('M48 112h40', PAPER, 6)}{P('M84 96l22 16-22 16z', PAPER)}{S('M48 88h28', PAPER, 6)}
{S('M600 160H520', INK, 10)}{R(474, 120, 60, 108, INK, rx=10)}{R(482, 128, 44, 92, BLU_L, rx=6)}{S('M494 150l18-12', PAPER, 4, op='.7')}
<!-- the dashboard -->
{floor(YEL_D, YEL)}{R(0, 326, 600, 14, YEL)}
<!-- Gopal: short hair with sideburns, big moustache, blue checked shirt -->
{top(BLU)}{vlines((172, 212, 252, 348, 388, 428), 290, 400, BLU_D, 6, '.55')}{hlines((318, 358), 140, 460, BLU_D, 6, '.55')}
{P('M256 274l44 32 44-32z', BLU_D)}
{head(skin, shade)}
{hair_cap(INK)}{R(216, 176, 16, 50, INK, rx=6)}{R(368, 176, 16, 50, INK, rx=6)}
{dots()}{brows(166)}{moustache(2)}{smile(236, 18)}
<!-- the steering wheel and his hands on it -->
<circle cx="300" cy="452" r="118" fill="none" stroke="{INK}" stroke-width="26"/>{C(300, 452, 34, INK)}
{S('M300 418v-80M270 440l-96-30M330 440l96-30', INK, 16)}{C(300, 452, 12, SLATE)}
{C(190, 366, 24, skin)}{C(410, 366, 24, skin)}
<!-- today's load on the seat beside him -->
{fr('watermelon', 470, 298, 54)}{fr('watermelon', 512, 290, 54)}{fr('watermelon', 548, 304, 50)}'''

# ---------------------------------------------------------------- 44 Teacher Hana: the kindergarten class
skin, shade = SKINS['light']


def _drawing(x, y, a, body, paper=PAPER):
    return G(R(0, 0, 74, 64, paper) + body + C(37, 6, 5, RED), f'translate({x} {y}) rotate({a})')


def _block(x, y, s, fill, mark):
    return R(x, y, s, s, fill, rx=6) + mark


ART['customer-hana'] = f'''
{tint(YEL_L, '.6')}{''.join(C(x, y, 4, PAPER, op='.6') for x in range(20, 600, 46) for y in range(70, 320, 46))}
{DISC}
{ev.bunting(-10, 14, 610, 14, 34, [RED, BLU, YEL, GRN, ORANGE, PINK, BLU_L, RED, YEL, GRN, BLU, ORANGE, PINK, GRN_L], 30, KRAFT)}
<!-- the cork board of drawings -->
{R(18, 92, 176, 188, KRAFT)}{R(18, 92, 176, 188, STONE, op='.25')}
{_drawing(30, 108, -6, C(36, 38, 14, YEL) + S('M16 22l6 6M56 22l-6 6M36 14v6', YEL, 4))}
{_drawing(112, 104, 5, fr('watermelon', 14, 12, 46))}
{_drawing(36, 196, 4, P('M14 58V34l23-18 23 18v24z', RED) + R(30, 42, 14, 16, INK))}
{_drawing(116, 192, -5, fr('mango', 16, 12, 42))}
<!-- the block tower and a giant crayon -->
{_block(452, 254, 72, RED, C(488, 290, 18, PAPER))}{_block(524, 254, 64, BLU, P('M556 268l20 34h-40z', PAPER))}
{_block(470, 186, 68, YEL, R(490, 206, 28, 28, PAPER))}{_block(484, 126, 58, GRN, C(513, 155, 14, PAPER))}
{G(R(0, 0, 30, 180, ORANGE, rx=4) + P('M0 0h30l-15-30z', KRAFT) + P('M10-20h10l-5-10z', ORANGE) + R(0, 30, 30, 10, ORANGE, op='.5') + R(0, 140, 30, 10, PAPER, op='.4'), 'translate(418 146) rotate(14)')}
<!-- the play mat -->
{floor(GRN_L, GRN)}{''.join(R(x, 340, 40, 60, PAPER, op='.18') for x in range(0, 600, 80))}
<!-- Hana: blue tudung, glasses, green baju kurung -->
{top(GRN)}{hijab(BLU, BLU_D, BLU_L, skin)}
{glasses(272, 328, 202, 20)}{dots(272, 328, 202)}{grin(238, 24)}
<!-- the exercise books, marked, with a gold star -->
{G(R(0, 52, 132, 22, RED, rx=3) + R(6, 30, 132, 22, BLU, rx=3) + R(-4, 8, 132, 22, YEL, rx=3) + R(4, -14, 132, 22, PAPER, rx=3)
   + S('M14-3h60', BLU_L, 3) + star(112, -16, 22, 9, 5, YEL_D) + star(112, -16, 15, 6, 5, YEL), 'translate(44 322) rotate(-4)')}'''

# ---------------------------------------------------------------- 45 Captain Ismail: at the gate before a flight
skin, shade = SKINS['tan']
ART['customer-ismail'] = f'''
{R(0, 0, 600, 400, PALE)}{R(0, 20, 600, 280, BLU_L)}{R(0, 214, 600, 86, STONE)}{S('M0 262H600', PAPER, 4, op='.6')}
{C(120, 70, 20, PAPER, op='.8')}{C(146, 70, 26, PAPER, op='.8')}
<!-- the plane outside, waiting -->
{P('M-10 170h200q40 0 50 22t-50 22H-10z', PAPER)}{P('M186 170q40 0 50 22h-30q-6-14-20-22z', BLU_D)}
{P('M16 170l-40-70h34l50 70z', RED)}{P('M60 200h90l-40 46H74z', STONE)}
{''.join(C(x, 186, 5, BLU) for x in range(60, 180, 18))}{R(150, 214, 6, 26, SLATE)}{C(153, 242, 7, INK)}
{vlines((150, 450), 20, 300, PAPER, 10)}{R(0, 20, 600, 10, PAPER)}{R(0, 290, 600, 10, PAPER)}
{DISC}
<!-- the departures board -->
{R(446, 50, 140, 112, INK, rx=6)}{''.join(R(458, y, 56, 12, YEL, rx=2) + R(522, y, 22, 12, GRN_L, rx=2) + R(550, y, 24, 12, PAPER, rx=2, op='.7') for y in (64, 86, 108, 130))}
<!-- the carpet -->
{floor(BLU_D, BLU)}{''.join(C(x, y, 4, BLU_L, op='.3') for x in range(20, 600, 40) for y in (350, 380))}
<!-- Ismail: pilot's cap and jacket, gold stripes, white shirt and black tie -->
{top(INK)}{P('M246 274h108l-54 70z', PAPER)}{tie(SLATE, INK)}{S('M300 330v70', SLATE, 14)}
{''.join(S(f'M{x} {y}h56', YEL, 5) for x in (150, 394) for y in (292, 304, 316))}
{head(skin, shade)}
{S('M222 200c0-20 4-30 10-36M378 200c0-20-4-30-10-36', SLATE, 8)}
{P('M200 136L218 168H382L400 136Q300 104 200 136z', INK)}{R(214, 154, 172, 20, INK)}{S('M216 160h168', YEL, 4)}
{P('M240 172h120q-6 18-60 18t-60-18z', SLATE)}
{C(300, 134, 11, YEL)}{P('M286 134q-24-8-36 2 18 0 36 6zM314 134q24-8 36 2-18 0-36 6z', YEL)}
{dots(270, 330, 204)}{brows(184)}{smile(238, 20)}
<!-- the bag he takes home: mangoes and watermelon -->
{P('M412 400l10-86h132l10 86z', RED)}{P('M412 400l10-86h20l-6 86z', RED_D, op='.6')}{S('M454 314q0-28 30-28t30 28', RED_D, 6)}{R(462, 344, 60, 26, PAPER, rx=4)}{S('M474 357h36', RED, 5)}
{fr('mango', 424, 266, 58)}{fr('watermelon', 476, 270, 56)}{fr('mango', 510, 278, 52)}{R(412, 310, 156, 10, RED_D)}'''

# ---------------------------------------------------------------- 46 Pastry Joyce: the patisserie counter
skin, shade = SKINS['light']


def _tart(x, base, w, top):
    return E(x, base - 6, w / 2, 12, KRAFT) + R(x - w / 2, base - 22, w, 16, KRAFT, rx=6) + E(x, base - 22, w / 2 - 6, 8, PAPER) + top


ART['customer-joyce'] = f'''
{tint(PINK, '.35')}{vlines(range(30, 600, 60), 0, 326, PAPER, 18, '.35')}
{DISC}
<!-- the glass case of tarts -->
{R(16, 128, 184, 198, SLATE)}{R(24, 136, 168, 182, BLU_L, op='.45')}{R(24, 226, 168, 8, SLATE)}
{_tart(66, 222, 70, fr('grape', 52, 172, 30))}{_tart(146, 222, 70, fr('apple', 132, 176, 28))}
{''.join(R(x, 282, 30, 34, PINK, rx=4) + C(x + 15, 276, 18, PAPER) + C(x + 15, 262, 8, RED) for x in (40, 92, 144))}
{S('M34 150l26-14M40 170l40-24', PAPER, 4, op='.6')}
<!-- the cake stand of macarons -->
{R(492, 92, 8, 190, YEL_D)}{E(496, 172, 70, 10, YEL_D)}{E(496, 270, 90, 12, YEL_D)}
{''.join(R(x - 18, 146, 36, 22, c, rx=11) + R(x - 18, 154, 36, 5, PAPER) for x, c in ((452, PINK), (496, GRN_L), (540, YEL_L)))}
{''.join(R(x - 18, 244, 36, 22, c, rx=11) + R(x - 18, 252, 36, 5, PAPER) for x, c in ((432, YEL_L), (476, PINK), (520, BLU_L), (564, PINK)))}
<!-- the counter -->
{floor(PAPER, PINK)}{R(0, 326, 600, 12, PINK)}
<!-- Joyce: black bob with a straight fringe, pink apron -->
{R(206, 150, 188, 112, INK, rx=40)}
{top(INK)}{P('M212 400V298q0-24 24-24h128q24 0 24 24v102z', PINK)}{S('M246 274q54 30 108 0', INK, 5)}{S('M212 300q-20 0-30 18M388 300q20 0 30 18', PINK, 6)}
{R(282, 340, 36, 24, RED, rx=6, op='.35')}
{head(skin, shade)}
{P('M218 186A82 82 0 01382 186V176H218z', INK)}{P('M218 178A82 82 0 01382 178Q300 150 218 178z', INK)}
{dots(272, 328, 200)}{smile(236, 18)}
<!-- her fruit tart, and the apples for the next one -->
{E(150, 382, 104, 20, PAPER)}{_tart(150, 380, 150, fr('grape', 96, 318, 46) + fr('grape', 150, 320, 44))}
{fr('apple', 260, 340, 52)}{fr('apple', 304, 346, 48)}'''

# ---------------------------------------------------------------- 47 Kamal the Tailor: the men's tailor
skin, shade = SKINS['tan']


def _roll(x, y, w, fill, dark):
    return R(x, y, w, 26, fill, rx=13) + C(x + w - 13, y + 13, 9, dark)


ART['customer-kamal'] = f'''
{tint(KRAFT, '.75')}{vlines(range(40, 600, 80), 0, 326, PALE, 3, '.5')}
{DISC}
<!-- shelves of cloth -->
{R(10, 92, 190, 10, SLATE)}{R(10, 190, 190, 10, SLATE)}{R(10, 288, 190, 10, SLATE)}
{_roll(18, 38, 84, BLU, BLU_D)}{_roll(104, 38, 84, RED, RED_D)}{_roll(30, 64, 140, GRN, GRN_D)}
{_roll(18, 136, 92, YEL, YEL_D)}{_roll(112, 136, 80, PAPER, STONE)}{_roll(24, 162, 148, BLU_L, BLU)}
{_roll(18, 234, 74, INK, SLATE)}{_roll(96, 234, 96, ORANGE, RED_D)}{_roll(40, 260, 132, GRN_L, GRN)}
<!-- a baju Melayu ready for Raya, and its samping -->
{S('M500 8v22', INK, 4)}{P('M500 30q-10 6-4 14h8q6-8-4-14z', INK)}{S('M440 60l60-24 60 24', INK, 5)}
{P('M436 64l64-20 64 20 34 70-26 14-18-34v130H446V114l-18 34-26-14z', GRN)}
{P('M486 52h28l-14 34z', GRN_D)}{''.join(C(500, y, 4, YEL) for y in (98, 120, 142))}
{P('M446 214h108v40H446z', YEL)}{''.join(P(f'M{x} 220l10 14-10 14-10-14z', RED_D) for x in range(462, 548, 22))}
<!-- the wooden floor -->
{floor(KRAFT, STONE)}{vlines((70, 190, 410, 530), 336, 400, STONE, 3, '.6')}
<!-- Kamal: songkok, glasses, moustache, tape measure round his neck -->
{top(PAPER)}{sleeves(PALE)}{P('M262 276l38 24 38-24', PAPER)}{S('M262 276l38 24 38-24', PALE, 4)}
{head(skin, shade)}
{P('M220 172L228 114Q300 98 372 114L380 172z', INK)}{S('M240 120q60-12 120 0', SLATE, 5, op='.7')}
{glasses(270, 330, 198, 20)}{dots(270, 330, 198)}{moustache(10)}
{S('M246 280c-14 30-18 70-16 120M354 280c14 30 18 70 16 120', YEL, 16)}
{''.join(S(f'M{230 + (y - 300) * -0.04:.0f} {y}h10', INK, 3) for y in range(300, 400, 14))}
{''.join(S(f'M{362 + (y - 300) * 0.04:.0f} {y}h10', INK, 3) for y in range(300, 400, 14))}
{C(420, 340, 18, RED)}{''.join(S(f'M{420 + dx} 340l{dx // 2} -16', SLATE, 2) for dx in (-8, 0, 8))}
<!-- his big shears, and lunch -->
{G(P('M0 0l150-14 4 8L0 8z', SLATE) + P('M0 8l150 14-4 8L0 0z', STONE) + C(-20, -10, 18, INK) + C(-20, -10, 9, PAPER) + C(-16, 22, 18, INK) + C(-16, 22, 9, PAPER) + C(4, 4, 6, YEL), 'translate(66 352) rotate(-14)')}
{fr('grape', 500, 318, 48)}{fr('apple', 536, 330, 44)}{fr('apple', 466, 334, 42)}'''

# ---------------------------------------------------------------- 48 Auntie Leela: at her front door
skin, shade = SKINS['brown']


def _kolam():
    pts = [(x, y) for x in (24, 60, 96) for y in (348, 380)] + [(42, 364), (78, 364)]
    loops = ''.join(f'M{x - 18} {y}q18-22 36 0q-18 22-36 0' for x, y in pts)
    return ''.join(C(x, y, 3.5, PAPER) for x, y in pts) + S(loops, PAPER, 3, op='.85')


def _lamp(x):
    return (P(f'M{x - 46} 326h92l-14-18h-64z', YEL_D) + R(x - 7, 150, 14, 160, YEL_D) + C(x, 230, 14, YEL_D) + C(x, 180, 10, YEL_D)
            + P(f'M{x - 54} 150h108q-14 20-54 20t-54-20z', YEL_D) + P(f'M{x - 54} 150h108q-14 10-54 10t-54-10z', YEL, op='.8')
            + ''.join(P(f'M{x + dx} 148c-10 0-12-12-2-24 4 10 10 12 2 24z', ORANGE) + C(x + dx - 1, 140, 3, YEL) for dx in (-38, 0, 38))
            + P(f'M{x} 100l10 26h-20z', YEL_D))


ART['customer-leela'] = f'''
{tint(ORANGE, '.22')}{''.join(C(x, y, 5, PAPER, op='.35') for x in range(26, 600, 52) for y in range(80, 320, 52))}
{DISC}
<!-- the thoranam of mango leaves and marigolds over the door -->
{S('M0 22q300 26 600 0', GRN_D, 4)}
{''.join(P(f'M{x - 12} {28 + 10 * math.sin(math.pi * x / 600):.0f}h24l-12 44z', GRN if i % 2 else LEAF) for i, x in enumerate(range(18, 600, 40)))}
{''.join(C(x, 30 + 10 * math.sin(math.pi * x / 600), 11, (YEL, ORANGE)[i % 2]) for i, x in enumerate(range(38, 600, 40)))}
<!-- the brass lamp, and the curry leaf plant -->
{_lamp(96)}
{P('M470 326l-12-74h112l-12 74z', ORANGE)}{R(452, 244, 124, 16, RED_D, rx=4)}
{''.join(leaf(514, 250, a, 46, GRN if i % 2 else GRN_D) for i, a in enumerate((-160, -130, -100, -70, -40, -15)))}
{S('M514 250V140', GRN_D, 4)}{''.join(leaf(514, y, a, 34, LEAF) for y, a in ((170, -150), (170, -30), (200, -160), (200, -20)))}
<!-- the doorstep, with this morning's kolam -->
{floor(SLATE, INK)}{_kolam()}
<!-- Leela: grey hair in a bun with jasmine, a bindi, an orange sari with a gold border -->
{top(GRN)}{P('M126 400v-66c0-36 30-60 66-60h50l120 126z', ORANGE)}{P('M242 274l120 126h-32L224 278z', YEL)}
{P('M408 274c36 0 66 24 66 60v66h-70z', ORANGE)}{S('M408 276v124', YEL, 8)}
{C(300, 104, 30, STONE)}{''.join(C(300 + 30 * math.cos(a), 104 + 30 * math.sin(a), 6, PAPER) for a in (3.6, 4.1, 4.6, 5.1, 5.6))}
{head(skin, shade)}
{P('M218 192A82 82 0 01382 192C372 160 340 146 300 146S228 160 218 192z', STONE)}{S('M300 146v16', SLATE, 3)}
{C(300, 172, 6, RED)}{happy(272, 328, 196)}{grin(228, 26)}{earrings(YEL, 232)}
<!-- the brass plate: a mango and three bunches of grapes -->
{E(450, 380, 110, 22, YEL_D)}{E(450, 376, 96, 14, YEL)}
{fr('grape', 362, 320, 56)}{fr('grape', 404, 312, 58)}{fr('grape', 448, 320, 54)}{fr('mango', 492, 296, 74)}'''

if __name__ == '__main__':
    for name in ART:
        save(name, svg(600, 400, ART[name]))
    print(len(ART), 'pictures written')
