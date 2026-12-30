"""Draw the app icon and write every file the app needs into assets/icon/.

    pip install -r scripts/icon/requirements.txt
    python3 scripts/icon/make_icon.py

Two meal cards from the day pop-up come in from opposite corners over the table cloth, each held
by a paw: your card shows a corner of the month grid, your partner's a to-do list. Shapes and
colours come from the app (DayPopup, MonthGrid, Paws, icons.tsx, appearanceDefaults.ts).

Files (1024 px unless noted):
- icon.svg / icon.png: the iOS icon (opaque), also the app.json fallback
- icon-dark.svg / .png: iOS 18 dark icon, transparent behind the cards (iOS draws the backdrop)
- icon-tinted.svg / .png: iOS 18 tinted icon, grey on black (iOS tints it)
- adaptive-foreground.png: Android adaptive icon picture layer; background colour is in app.json
- icon-monochrome.svg / adaptive-monochrome.png: Android 13+ themed icon layer
- play-store-512.png: for the Play Console listing (uploaded there, not set in app.json)
"""
from pathlib import Path

import cairosvg
from PIL import Image

OUT = Path(__file__).resolve().parents[2] / 'assets' / 'icon'
S = 1024
K = 3.4  # icon px per app point

INK = '#22302D'       # colors.ink
ME = '#4B635F'        # your default member colour
PARTNER = '#EACAEE'   # partner's default colour
PINK_INK = '#C384C9'  # a deeper partner pink, so the to-dos read on a white card

LIGHT = dict(
    bg='#E8F3F1',              # colors.page
    card='#FFFFFF', card_line='#CFDCD9', inner_line='#CFDCD9',
    me_ring=ME,
    cloth='#FFC9A3', cloth_line='#E8935A',
    empty_day='#FFFFFF', today_ring=INK, badge_edge='#FFFFFF',
    done_bar='#F1DCF3',
)
DARK = dict(
    bg=None,
    card='#1C2624', card_line='#33423F', inner_line='#3A4A46',
    me_ring='#8FB3AC',
    cloth='#5C3F2C', cloth_line='#8A5A3A',
    empty_day='#26322F', today_ring='#E8F3F1', badge_edge='#1C2624',
    done_bar='#5A3F5D',
)

# your card off the top-left corner, your partner's off the bottom-right; only corners show
P1 = (-860, -480, 1520, 960)
P2 = (364, 544, 1520, 960)
# paws: tip position, angle, scale
PAW_ME = (232, 428, 150, 3.0)
PAW_PARTNER = (850, 628, -62, 3.0)

# the month grid (MonthGrid.tsx): a circle per day in its meal's list tint with the meal-type
# icon, a ring round today, a badge where your partner planned something different
D, PITCH_X, PITCH_Y = 98, 112, 126
TINT = {'b': '#CBE3F9', 'g': '#BFEBD9', 'p': '#FFD6BC', 'l': '#DFD5F8'}
# the default meal-type icons and colours, on icons.tsx's 24-unit grid
ICONS = {
    'cook': ('#6B3FA0', '<path d="M6.5 14.5a3.5 3.5 0 0 1 .3-6.9 5.2 5.2 0 0 1 10.4 0 3.5 3.5 0 0 1 .3 6.9"/>'
                        '<path d="M6.5 14.5V19a1.5 1.5 0 0 0 1.5 1.5h8a1.5 1.5 0 0 0 1.5-1.5v-4.5"/><path d="M6.5 17.5h11"/>'),
    'out': ('#2A7D4E', '<path d="M7.5 3v18"/><path d="M4 3v5a3.5 3.5 0 0 0 7 0V3"/><path d="M17.5 21V3c-2.6 1.6-4 4.8-4 8.5V14h4"/>'),
    'left': ('#DB4C93', '<rect x="2" y="6" width="20" height="4" rx="1.5"/>'
                        '<path d="M3.8 10l1 6.3a2.2 2.2 0 0 0 2.2 1.9h10a2.2 2.2 0 0 0 2.2-1.9l1-6.3"/>'
                        '<path d="M4.4 14c2.5-1.6 5 1.6 7.6 0s5.1-1.6 7.6 0"/>'),
    'unsure': ('#A35A1F', '<g transform="translate(-2.1 -2.1) scale(1.18)">'
                          '<path d="M9.3 6h5.4c1.3 0 1.9 1.5 1 2.4l-2.7 2.8a1.4 1.4 0 0 1-2 0L8.3 8.4c-.9-.9-.3-2.4 1-2.4z" fill="{c}"/>'
                          '<path d="M12 11.5v3"/><path d="M12 14.5c0 2.3-1.7 3.8-4 3.8s-4-1.5-4-3.6"/><path d="M12 14.5c0 2.3 1.7 3.8 4 3.8s4-1.5 4-3.6"/></g>'),
}
MEALS = {27: ('g', 'out'), 26: ('l', 'cook'), 25: ('p', 'cook'), 24: ('b', 'left'), 21: ('l', 'cook'), 20: ('g', 'out'),
         18: ('p', 'unsure'), 17: ('b', 'cook'), 14: ('g', 'left'), 13: ('l', 'out'), 11: ('p', 'cook'),
         10: ('b', 'unsure'), 7: ('g', 'cook'), 6: ('p', 'out'), 4: ('l', 'left'), 3: ('b', 'cook')}
THEIRS = {25, 20, 13, 6}
TODAY = 26
# the to-do list: row centre, bar length, done
TODOS = [(690, 300, True), (800, 250, False), (910, 330, False), (1020, 280, False)]

MONO_W = 24  # one-colour line width in art px; about 1.5dp once Android shows the icon
PAW_PATH = 'M1200 6H44C38 1 26 0 17 3C6 6 2 13 2 20S6 34 17 37C26 40 38 39 44 34H1200'


def paw_transform(tip_x, tip_y, angle, scale):
    return f'translate({tip_x} {tip_y}) scale({scale}) rotate({angle}) translate(-2 -20)'


def card(x, y, w, h, ring, p):
    """The app's meal card (DayPopup ring / ringColor / ringLine), scaled by K, with its shadow."""
    r_app = 28
    i1, i2 = 4 * K, 13 * K
    shadow = ''.join(
        f'<rect x="{x - d}" y="{y + 6*K + d}" width="{w + 2*d}" height="{h + 2*d}" rx="{r_app*K + d}" fill="#0A1C16" opacity="{o}"/>'
        for d, o in [(18, 0.03), (12, 0.04), (6, 0.05), (2, 0.06)]
    )
    return (f'<g>{shadow}'
            f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r_app*K}" fill="{p["card"]}" stroke="{p["card_line"]}" stroke-width="{K}"/>'
            f'<rect x="{x + i1 + K}" y="{y + i1 + K}" width="{w - 2*i1 - 2*K}" height="{h - 2*i1 - 2*K}" rx="{(r_app - 5)*K}" fill="none" stroke="{ring}" stroke-width="{2*K}"/>'
            f'<rect x="{x + i2}" y="{y + i2}" width="{w - 2*i2}" height="{h - 2*i2}" rx="{(r_app - 14)*K}" fill="none" stroke="{p["inner_line"]}" stroke-width="{K}"/>'
            '</g>')


def insides():
    """Clips for the area inside each card's inner line, so grid and list stop at it."""
    def clip(name, x, y, w, h):
        i = 13 * K + 12
        return f'<clipPath id="{name}"><rect x="{x + i}" y="{y + i}" width="{w - 2*i}" height="{h - 2*i}" rx="{11 * K}"/></clipPath>'
    return f'<defs>{clip("inside1", *P1)}{clip("inside2", *P2)}</defs>'


def paw(pos, fill, toe, stripe):
    """The app's paw (components/Paws.tsx), its arm running off the icon."""
    return (f'<g transform="{paw_transform(*pos)}">'
            f'<path d="{PAW_PATH}" fill="{fill}" stroke="{INK}" stroke-width="3.2" stroke-linejoin="round"/>'
            f'<path d="M3.5 14.5H13M3.5 25.5H13" stroke="{toe}" stroke-width="3" stroke-linecap="round" fill="none"/>'
            f'<path d="M62 7.5V16M74 7.5V19M86 7.5V16" stroke="{stripe}" stroke-width="5" stroke-linecap="round" fill="none"/>'
            '</g>')


def meal_icon(kind, cx, cy, size):
    color, body = ICONS[kind]
    return (f'<g transform="translate({cx - size/2} {cy - size/2}) scale({size / 24})" fill="none" stroke="{color}" '
            f'stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">{body.replace("{c}", color)}</g>')


def calendar(p=None):
    """The corner of a month (days 2–28), running on past the card's corner. p=None: one colour."""
    right, bottom = 566, 386
    out = ''
    for r in range(4):
        for c in range(6):
            day = 28 - 7 * r - c
            cx, cy = right - D / 2 - c * PITCH_X, bottom - D / 2 - r * PITCH_Y
            meal = MEALS.get(day)
            if p is None:  # meal days solid, the rest rings
                out += (f'<circle cx="{cx}" cy="{cy}" r="{D/2}" fill="currentColor"/>' if meal else
                        f'<circle cx="{cx}" cy="{cy}" r="{D/2 - MONO_W*0.4}" fill="none" stroke="currentColor" stroke-width="{MONO_W*0.8}"/>')
                continue
            if meal:
                out += f'<circle cx="{cx}" cy="{cy}" r="{D/2}" fill="{TINT[meal[0]]}"/>'
            else:
                out += (f'<circle cx="{cx}" cy="{cy}" r="{D/2}" fill="{p["empty_day"]}"/>'
                        f'<circle cx="{cx}" cy="{cy}" r="{D/2 - 2}" fill="none" stroke="{p["inner_line"]}" stroke-width="4"/>')
            if day == TODAY:
                out += f'<circle cx="{cx}" cy="{cy}" r="{D/2 - 3.5}" fill="none" stroke="{p["today_ring"]}" stroke-width="7"/>'
            if meal:
                out += meal_icon(meal[1], cx, cy, 58)
            if day in THEIRS:
                out += f'<circle cx="{cx + D*0.34}" cy="{cy + D*0.36}" r="19" fill="#F3E2F6" stroke="{p["badge_edge"]}" stroke-width="6"/>'
    return out


def tick(x, y, a, color, width):
    return (f'<path d="M{x + a*0.24} {y + a*0.52} L{x + a*0.43} {y + a*0.70} L{x + a*0.77} {y + a*0.32}" '
            f'fill="none" stroke="{color}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"/>')


def todo(p=None):
    """A to-do list, the first thing done, rows running on past the bottom. p=None: one colour."""
    out = ''
    size, bx = 76, 452
    for y, bar, done in TODOS:
        top, r = y - size / 2, size * 0.22
        if p is None:
            out += f'<rect x="{bx}" y="{top}" width="{size}" height="{size}" rx="{r}" fill="none" stroke="currentColor" stroke-width="{MONO_W*0.8}"/>'
            if done:
                out += tick(bx, top, size, 'currentColor', MONO_W * 0.8)
            colour = 'currentColor'
        else:
            if done:
                out += f'<rect x="{bx}" y="{top}" width="{size}" height="{size}" rx="{r}" fill="{PINK_INK}"/>' + tick(bx, top, size, '#FFFFFF', size * 0.13)
            else:
                out += f'<rect x="{bx + 3.5}" y="{top + 3.5}" width="{size - 7}" height="{size - 7}" rx="{r}" fill="{p["card"]}" stroke="{PINK_INK}" stroke-width="7"/>'
            colour = p['done_bar'] if done else PINK_INK
        out += f'<rect x="560" y="{y - 14}" width="{bar}" height="28" rx="14" fill="{colour}"/>'
    return out


def scene(p, view=f'0 0 {S} {S}'):
    """The colour icon. The background reaches past the square for Android's zoomed-out view."""
    bg = f'<rect x="-600" y="-600" width="2224" height="2224" fill="{p["bg"]}"/>' if p['bg'] else ''
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="{view}">
  <title>Irilia Calendar</title>
  {insides()}
  {bg}
  <rect x="-600" y="380" width="2224" height="270" fill="{p["cloth"]}"/>
  <rect x="-600" y="404" width="2224" height="7" fill="{p["cloth_line"]}"/>
  <rect x="-600" y="620" width="2224" height="7" fill="{p["cloth_line"]}"/>
  {card(*P1, p["me_ring"], p)}
  <g clip-path="url(#inside1)">{calendar(p)}</g>
  {card(*P2, PARTNER, p)}
  <g clip-path="url(#inside2)">{todo(p)}</g>
  {paw(PAW_ME, '#DDEFE9', INK, ME)}
  {paw(PAW_PARTNER, '#FFE8FE', INK, PARTNER)}
</svg>
'''


def one_colour(scale, colour, background=None):
    """Outlines only, in currentColor: Android's themed layer (scaled to its safe area) and iOS tinted.
    Card lines under a paw are cut away so the paw reads as in front."""
    def card_line(x, y, w, h):
        i = 5 * K + MONO_W / 2
        return f'<rect x="{x + i}" y="{y + i}" width="{w - 2*i}" height="{h - 2*i}" rx="{23 * K}" fill="none" stroke="currentColor" stroke-width="{MONO_W}"/>'

    cuts, paws = '', ''
    for pos in (PAW_ME, PAW_PARTNER):
        t, sw = paw_transform(*pos), MONO_W / pos[3]
        cuts += f'<path transform="{t}" d="{PAW_PATH}" fill="black" stroke="black" stroke-width="{sw}"/>'
        paws += (f'<g transform="{t}" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">'
                 f'<path d="{PAW_PATH}" stroke-width="{sw}"/>'
                 f'<path d="M5 14.5H14M5 25.5H14" stroke-width="{sw * 0.8}"/>'
                 f'<path d="M64 10V16M78 10V18M92 10V16" stroke-width="{sw * 0.8}"/></g>')
    offset = S / 2 * (1 - scale)
    bg = f'<rect width="{S}" height="{S}" fill="{background}"/>' if background else ''
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="0 0 {S} {S}" color="{colour}">
  <title>Irilia Calendar (one colour)</title>
  {insides()}
  <defs>
    <mask id="underPaws" maskUnits="userSpaceOnUse" x="-2000" y="-2000" width="5000" height="5000">
      <rect x="-2000" y="-2000" width="5000" height="5000" fill="white"/>{cuts}
    </mask>
  </defs>
  {bg}
  <g transform="translate({offset} {offset}) scale({scale})">
    <g mask="url(#underPaws)">
      {card_line(*P1)}{card_line(*P2)}
      <g clip-path="url(#inside1)">{calendar()}</g>
      <g clip-path="url(#inside2)">{todo()}</g>
    </g>
    {paws}
  </g>
</svg>
'''


def png(svg, name, size=S, opaque=True):
    path = OUT / name
    cairosvg.svg2png(bytestring=svg.encode(), write_to=str(path), output_width=size, output_height=size)
    if opaque:  # Apple rejects icons with an alpha channel
        Image.open(path).convert('RGB').save(path)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    light, dark = scene(LIGHT), scene(DARK)
    themed = one_colour(72 / 108, '#FFFFFF')         # Android shows 72dp of the 108dp layer
    tinted = one_colour(1, '#E6E6E6', 'black')
    for name, svg in [('icon.svg', light), ('icon-dark.svg', dark), ('icon-tinted.svg', tinted), ('icon-monochrome.svg', themed)]:
        (OUT / name).write_text(svg)
    png(light, 'icon.png')
    png(dark, 'icon-dark.png', opaque=False)
    png(tinted, 'icon-tinted.png')
    png(scene(LIGHT, view=f'-256 -256 {S + 512} {S + 512}'), 'adaptive-foreground.png')
    png(themed, 'adaptive-monochrome.png', opaque=False)
    png(light, 'play-store-512.png', 512)
    print(f'wrote {OUT}')


if __name__ == '__main__':
    main()
