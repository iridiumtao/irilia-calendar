"""Draw the app icon and write every file the app needs into assets/icon/.

    pip install -r scripts/icon/requirements.txt
    python3 scripts/icon/make_icon.py

Four days of the month grid in a 2×2 square, each showing one thing the app does:
- top left: a meal planned as "not sure yet" (its default nose icon), with your partner's badge
- top right: the day number, 25, with your shopping-trip dot
- bottom left: a plate, drawn like the plans in the day pop-up, with a heart and your partner's badge
- bottom right: a done to-do, in the partner pink
Shapes and colours come from the app (MonthGrid, DayPopup, icons.tsx, appearanceDefaults.ts,
theme.ts); the number is set in the app's day-number font, Josefin Sans, turned into outlines.

Files (1024 px unless noted):
- icon.svg / icon.png: the iOS icon (opaque), also the app.json fallback
- icon-dark.svg / .png: iOS 18 dark icon, transparent behind the shapes (iOS draws the backdrop)
- icon-tinted.svg / .png: iOS 18 tinted icon, grey on black (iOS tints it)
- adaptive-foreground.png: Android adaptive icon picture layer; background colour is in app.json
- icon-monochrome.svg / adaptive-monochrome.png: Android 13+ themed icon layer
- play-store-512.png: for the Play Console listing (uploaded there, not set in app.json)
"""
import io
from pathlib import Path

import resvg_py
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets' / 'icon'
FONT = ROOT / 'assets' / 'fonts' / 'JosefinSans-Regular.ttf'
S = 1024

INK = '#22302D'  # colors.ink

LIGHT = dict(
    bg='#E8F3F1',                       # colors.page, also app.json's adaptive background
    unsure='#A8D4F7', day='#FFBE94',    # the blue and peach meal tints, made brighter for the icon
    todo='#B866C0',                     # the to-do list's partner pink, made richer
    plate='#FFFFFF', plate_line='#CFDCD9', plate_ring='#4B635F',  # DayPopup ring, in your colour
    heart='#DB4C93',                    # the leftovers pink
    partner='#E6A9EC',                  # partner's default colour, made richer
    me='#4B635F',                       # your default member colour
)
DARK = dict(
    LIGHT, bg=None,
    plate='#1C2624', plate_line='#33423F', plate_ring='#8FB3AC',
    me='#8FB3AC',
)

# the four days: centres and radius
R = 138
TL, TR, BL, BR = (354, 354), (670, 354), (354, 670), (670, 670)
# badges sit on a day's edge, cut out of it by a gap
BADGE_R, CUT_R = 36, 52
PARTNER_BADGES = [(448, 448), (448, 764)]  # on the not-sure day and the plate
MY_DOT = (779, 269)                        # on the 25, where MonthGrid puts a shopping trip
# the plate (DayPopup's Ring): outer edge, ring in your colour, the line round the well
PLATE_EDGE = (219, 535, 270, 72, 6)        # x/y, size, corner radius, line width
PLATE_RING = (238, 554, 232, 56, 12)
PLATE_WELL = (260.5, 576.5, 187, 36, 5)

NOSE = ('<g transform="translate(-2.1 -2.1) scale(1.18)">'
        '<path d="M9.3 6h5.4c1.3 0 1.9 1.5 1 2.4l-2.7 2.8a1.4 1.4 0 0 1-2 0L8.3 8.4c-.9-.9-.3-2.4 1-2.4z" fill="{c}"/>'
        '<path d="M12 11.5v3"/><path d="M12 14.5c0 2.3-1.7 3.8-4 3.8s-4-1.5-4-3.6"/>'
        '<path d="M12 14.5c0 2.3 1.7 3.8 4 3.8s4-1.5 4-3.6"/></g>')  # icons.tsx, MealType.NotSure
NOSE_COLOUR, NOSE_SIZE = '#A35A1F', 168
HEART = 'M0 35C-45 5-50-25-25-32C-10-36 0-25 0-18C0-25 10-36 25-32C50-25 45 5 0 35Z'
HEART_AT = 'translate(354 672) scale(1.45)'
TICK = 'M604 673l49 49 81-93'
DAY, DAY_SIZE, DAY_BASELINE = '25', 140, 400

MONO_RING = 24  # the plate ring's width in the one-colour icons


def number_path(text, size, cx, baseline):
    """The text in Josefin Sans as one SVG path, centred on cx."""
    font = TTFont(FONT)
    glyphs, cmap, hmtx = font.getGlyphSet(), font.getBestCmap(), font['hmtx']
    scale = size / font['head'].unitsPerEm
    names = [cmap[ord(ch)] for ch in text]
    width = sum(hmtx[n][0] for n in names) * scale
    pen = SVGPathPen(glyphs)
    x = cx - width / 2
    for n in names:
        glyphs[n].draw(TransformPen(pen, (scale, 0, 0, -scale, x, baseline)))
        x += hmtx[n][0] * scale
    return pen.getCommands()


def rrect(box, **attrs):
    x, y, size, r, width = box
    extra = ' '.join(f'{k.replace("_", "-")}="{v}"' for k, v in attrs.items())
    return f'<rect x="{x}" y="{y}" width="{size}" height="{size}" rx="{r}" stroke-width="{width}" {extra}/>'


def nose(colour):
    cx, cy = TL
    return (f'<g transform="translate({cx - NOSE_SIZE/2} {cy - NOSE_SIZE/2}) scale({NOSE_SIZE / 24})" fill="none" '
            f'stroke="{colour}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">{NOSE.format(c=colour)}</g>')


def badge_cuts():
    """A mask that cuts the gap round each badge out of the shapes under it."""
    holes = ''.join(f'<circle cx="{x}" cy="{y}" r="{CUT_R}" fill="black"/>' for x, y in PARTNER_BADGES + [MY_DOT])
    return (f'<mask id="cuts" maskUnits="userSpaceOnUse" x="0" y="0" width="{S}" height="{S}">'
            f'<rect width="{S}" height="{S}" fill="white"/>{holes}</mask>')


def scene(p, view=f'0 0 {S} {S}', digits=None):
    """The colour icon. The background reaches past the square for Android's zoomed-out view."""
    digits = digits or number_path(DAY, DAY_SIZE, TR[0], DAY_BASELINE)
    bg = f'<rect x="-600" y="-600" width="2224" height="2224" fill="{p["bg"]}"/>' if p['bg'] else ''
    badges = ''.join(f'<circle cx="{x}" cy="{y}" r="{BADGE_R}" fill="{p["partner"]}"/>' for x, y in PARTNER_BADGES)
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="{view}">
  <title>Irilia Calendar</title>
  <defs>{badge_cuts()}</defs>
  {bg}
  <g mask="url(#cuts)">
    <circle cx="{TL[0]}" cy="{TL[1]}" r="{R}" fill="{p["unsure"]}"/>
    {nose(NOSE_COLOUR)}
    <circle cx="{TR[0]}" cy="{TR[1]}" r="{R}" fill="{p["day"]}"/>
    <path d="{digits}" fill="{INK}"/>
    {rrect(PLATE_EDGE, fill=p["plate"], stroke=p["plate_line"])}
    {rrect(PLATE_RING, fill="none", stroke=p["plate_ring"])}
    {rrect(PLATE_WELL, fill="none", stroke=p["plate_line"])}
    <path transform="{HEART_AT}" d="{HEART}" fill="{p["heart"]}" stroke="{p["heart"]}" stroke-width="4" stroke-linejoin="round"/>
    <circle cx="{BR[0]}" cy="{BR[1]}" r="{R}" fill="{p["todo"]}"/>
    <path d="{TICK}" fill="none" stroke="#FFFFFF" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
  {badges}
  <circle cx="{MY_DOT[0]}" cy="{MY_DOT[1]}" r="{BADGE_R}" fill="{p["me"]}"/>
</svg>
'''


def one_colour(scale, colour, background=None, digits=None):
    """One colour, for Android's themed layer (scaled to its safe area) and iOS tinted: the days
    solid with their marks cut out, the plate as its ring with the heart, the badges solid."""
    digits = digits or number_path(DAY, DAY_SIZE, TR[0], DAY_BASELINE)
    x, y, size, r, _ = PLATE_RING
    shape = f'''
      <circle cx="{TL[0]}" cy="{TL[1]}" r="{R}" fill="white"/>
      <circle cx="{TR[0]}" cy="{TR[1]}" r="{R}" fill="white"/>
      <circle cx="{BR[0]}" cy="{BR[1]}" r="{R}" fill="white"/>
      {nose('black')}
      <path d="{digits}" fill="black"/>
      <path d="{TICK}" fill="none" stroke="black" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="{x}" y="{y}" width="{size}" height="{size}" rx="{r}" fill="none" stroke="white" stroke-width="{MONO_RING}"/>
      <path transform="{HEART_AT}" d="{HEART}" fill="white" stroke="white" stroke-width="4" stroke-linejoin="round"/>
      {''.join(f'<circle cx="{bx}" cy="{by}" r="{CUT_R}" fill="black"/>' for bx, by in PARTNER_BADGES + [MY_DOT])}
      {''.join(f'<circle cx="{bx}" cy="{by}" r="{BADGE_R}" fill="white"/>' for bx, by in PARTNER_BADGES + [MY_DOT])}'''
    offset = S / 2 * (1 - scale)
    bg = f'<rect width="{S}" height="{S}" fill="{background}"/>' if background else ''
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="0 0 {S} {S}">
  <title>Irilia Calendar (one colour)</title>
  <defs>
    <mask id="shape" maskUnits="userSpaceOnUse" x="0" y="0" width="{S}" height="{S}">
      <g transform="translate({offset} {offset}) scale({scale})">{shape}
      </g>
    </mask>
  </defs>
  {bg}
  <rect width="{S}" height="{S}" fill="{colour}" mask="url(#shape)"/>
</svg>
'''


def png(svg, name, size=S, opaque=True):
    # resvg, not cairosvg: cairosvg ignores the black in a mask, so nothing would be cut out
    image = Image.open(io.BytesIO(bytes(resvg_py.svg_to_bytes(svg_string=svg, width=size, height=size))))
    if opaque:  # Apple rejects icons with an alpha channel
        image = image.convert('RGB')
    image.save(OUT / name)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    digits = number_path(DAY, DAY_SIZE, TR[0], DAY_BASELINE)
    light, dark = scene(LIGHT, digits=digits), scene(DARK, digits=digits)
    themed = one_colour(72 / 108, '#FFFFFF', digits=digits)   # Android shows 72dp of the 108dp layer
    tinted = one_colour(1, '#E6E6E6', 'black', digits=digits)
    for name, svg in [('icon.svg', light), ('icon-dark.svg', dark), ('icon-tinted.svg', tinted), ('icon-monochrome.svg', themed)]:
        (OUT / name).write_text(svg)
    png(light, 'icon.png')
    png(dark, 'icon-dark.png', opaque=False)
    png(tinted, 'icon-tinted.png')
    png(scene(LIGHT, view=f'-256 -256 {S + 512} {S + 512}', digits=digits), 'adaptive-foreground.png')
    png(themed, 'adaptive-monochrome.png', opaque=False)
    png(light, 'play-store-512.png', 512)
    print(f'wrote {OUT}')


if __name__ == '__main__':
    main()
