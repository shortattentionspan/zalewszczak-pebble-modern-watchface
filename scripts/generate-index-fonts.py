#!/usr/bin/env python3
"""Cuts the numbers out of the bitmap indices and writes them as small pixel fonts (digits only), so they can be
drawn anywhere on the dial: resources/common/fonts/Index*.ttf, with a copy for the settings page.

One font pixel is one screen pixel at the font's own size, which is the digit height: use exactly that size in
package.json. Digits a picture does not have (Bell: only 1 2 3 6 9) become blanks.
Needs Pillow, NumPy and fontTools. Run: python3 scripts/generate-index-fonts.py
"""
import base64
import math
import os

import numpy as np
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from PIL import Image

RES = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'resources')
UNIT = 64  # font units per pixel
# font name -> picture
FONTS = {
    'IndexModern': 'square/indices/modern',
    'IndexShadow': 'square/indices/shadow',
    'IndexBell': 'extras/square/indices/bell',
    'IndexModernBold': 'extras/square/indices/modern_bold',
    'IndexModernF': 'extras/square/indices/modern_f',
    'IndexModernH': 'extras/square/indices/modern_h',
    'IndexModernP': 'extras/square/indices/modern_p',
    'IndexModernS': 'extras/square/indices/modern_s',
    'IndexModernW': 'extras/square/indices/modern_w',
    'IndexTrack': 'extras/square/indices/track',
    # 144x168 watches (Shadow and Bell have the same digits on every screen)
    'IndexModernSmall': 'legacy/indices/modern',
    'IndexHeavySmall': 'legacy/indices/modern_f',
    'IndexModernPSmall': 'legacy/indices/modern_p',
    'IndexSquaredSmall': 'legacy/indices/modern_pr',
    'IndexQuickieSmall': 'legacy/indices/modern_w',
}


def blobs(ink):
    """8-connected groups of ink pixels, as arrays of (y, x)."""
    todo = set(zip(*(a.tolist() for a in np.nonzero(ink))))
    while todo:
        stack, found = [todo.pop()], []
        while stack:
            y, x = stack.pop()
            found.append((y, x))
            for q in [(y + dy, x + dx) for dy in (-1, 0, 1) for dx in (-1, 0, 1)]:
                if q in todo:
                    todo.remove(q)
                    stack.append(q)
        yield np.array(found)


def digits_of(picture):
    """{digit: bool array}: everything but the ticks (they touch the screen edge), grouped by hour position."""
    ink = np.array(Image.open(os.path.join(RES, picture + '_background.png')).convert('RGBA'))[:, :, 3] >= 128
    h, w = ink.shape
    hours = {}
    for b in blobs(ink):
        (y0, x0), (y1, x1) = b.min(0), b.max(0)
        if min(y0, x0, h - 1 - y1, w - 1 - x1) < 3:
            continue
        cy, cx = b.mean(0)
        hour = round(math.degrees(math.atan2((cx - w / 2) / w, (h / 2 - cy) / h)) / 30) % 12 or 12
        hours.setdefault(hour, []).append(b)
    cut = {}
    for hour, parts in hours.items():
        p = np.vstack(parts)
        p = p - p.min(0)
        cut[hour] = np.zeros(p.max(0) + 1, bool)
        cut[hour][p[:, 0], p[:, 1]] = True
    out = {str(n): cut[n] for n in range(1, 10) if n in cut}
    if 10 in cut:  # the 0 is what is left of the 10 after its 1
        rest = cut[10][:, out['1'].shape[1]:]
        out['0'] = rest[:, np.nonzero(rest.any(0))[0][0]:]
    if '1' not in out and 12 in cut:  # Bell: 1 and 2 come from the 12
        gap = np.nonzero(~cut[12].any(0))[0]
        out['1'], out['2'] = cut[12][:, :gap[0]], cut[12][:, gap[-1] + 1:]
    return out


def outline(pen, ink, left, height):
    """Traces the pixel edges (clockwise around ink) as closed contours."""
    h, w = ink.shape
    at = lambda y, x: 0 <= y < h and 0 <= x < w and ink[y, x]
    edges = {}
    for y, x in zip(*(a.tolist() for a in np.nonzero(ink))):
        for free, a, b in ((not at(y - 1, x), (x, y), (x + 1, y)), (not at(y, x + 1), (x + 1, y), (x + 1, y + 1)),
                           (not at(y + 1, x), (x + 1, y + 1), (x, y + 1)), (not at(y, x - 1), (x, y + 1), (x, y))):
            if free:
                edges.setdefault(a, []).append(b)
    while edges:
        start = p = next(iter(edges))
        points, step = [], None
        while p in edges:
            nexts = edges[p]
            # where two pixels touch by a corner, turn right: each pixel keeps its own contour
            q = nexts[0]
            if len(nexts) > 1 and step:
                q = next(n for n in nexts if (n[0] - p[0], n[1] - p[1]) == (-step[1], step[0]))
            nexts.remove(q)
            if not nexts:
                del edges[p]
            if (q[0] - p[0], q[1] - p[1]) != step:
                points.append(p)
            step, p = (q[0] - p[0], q[1] - p[1]), q
            if p == start:
                break
        for i, (x, y) in enumerate(points):
            (pen.lineTo if i else pen.moveTo)(((x + left) * UNIT, (height - y) * UNIT))
        pen.closePath()


def write_font(name, digits):
    height = max(d.shape[0] for d in digits.values())
    space = max(2, round(height / 10))
    glyphs, metrics = {'.notdef': TTGlyphPen(None).glyph()}, {'.notdef': (height * UNIT // 2, 0)}
    for c in '0123456789':
        pen = TTGlyphPen(None)
        ink = digits.get(c)
        if ink is not None:
            outline(pen, ink, space // 2, height)
        glyphs['d' + c] = pen.glyph()
        width = ink.shape[1] + space if ink is not None else height // 2
        metrics['d' + c] = (width * UNIT, (space // 2) * UNIT)
    fb = FontBuilder(height * UNIT, isTTF=True)
    fb.setupGlyphOrder(list(glyphs))
    fb.setupCharacterMap({ord(c): 'd' + c for c in '0123456789'})
    fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=height * UNIT, descent=0)
    fb.setupNameTable({'familyName': name, 'styleName': 'Regular'})
    fb.setupOS2(sTypoAscender=height * UNIT, sTypoDescender=0, usWinAscent=height * UNIT, usWinDescent=0)
    fb.setupPost()
    fb.font['head'].created = fb.font['head'].modified = 3786912000  # fixed: same bytes on every run
    fb.font.recalcTimestamp = False
    fb.save(os.path.join(RES, 'common', 'fonts', name + '.ttf'))
    print('%-20s %2d px  digits %s' % (name, height, ''.join(sorted(digits))))


for font, picture in FONTS.items():
    write_font(font, digits_of(picture))

# the same files for the settings page
with open(os.path.join(RES, '..', 'src', 'pkjs', 'data', 'generated', 'index-font-data.js'), 'w') as js:
    js.write('// GENERATED FILE -- do not edit by hand. Produced by scripts/generate-index-fonts.py.\nmodule.exports = {\n')
    for font in FONTS:
        with open(os.path.join(RES, 'common', 'fonts', font + '.ttf'), 'rb') as ttf:
            js.write("  %s: 'data:font/ttf;base64,%s',\n" % (font, base64.b64encode(ttf.read()).decode()))
    js.write('};\n')
