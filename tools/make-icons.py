"""Render the PNG icons and the social card from the same geometry as public/favicon.svg.

    python tools/make-icons.py        (needs Pillow)

The mark: an arched gate with two leaves. The left leaf is solid, the right leaf is veiled (bars).
Flat colours only.
"""
import os
from PIL import Image, ImageChops, ImageDraw, ImageFont

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public')
INK, LIME, PAPER, MUTED = (11, 11, 12), (197, 240, 74), (244, 241, 234), (150, 150, 144)
BARS = [15, 23.5, 32, 40.5, 49]          # top of each 5-unit bar in the right leaf

def mark_mask(n):
    """The mark as an L mask on a 64-unit grid scaled to n pixels."""
    u = n / 64
    arch = Image.new('L', (n, n), 0)
    d = ImageDraw.Draw(arch)
    d.ellipse([14 * u, 10 * u, 50 * u, 46 * u], fill=255)
    d.rectangle([14 * u, 28 * u, 50 * u, 54 * u], fill=255)
    leaves = Image.new('L', (n, n), 0)
    d = ImageDraw.Draw(leaves)
    d.rectangle([14 * u, 8 * u, 30.5 * u, 54 * u], fill=255)
    for y in BARS:
        d.rectangle([33.5 * u, y * u, 50.5 * u, (y + 5) * u], fill=255)
    return ImageChops.multiply(arch, leaves)

def icon(size, rounded=True):
    n = size * 4
    img = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    plate = Image.new('L', (n, n), 0)
    ImageDraw.Draw(plate).rounded_rectangle([0, 0, n - 1, n - 1], radius=(13 * n / 64 if rounded else 0), fill=255)
    img.paste(Image.new('RGB', (n, n), LIME), (0, 0), plate)
    img.paste(Image.new('RGB', (n, n), INK), (0, 0), mark_mask(n))
    return img.resize((size, size), Image.LANCZOS)

def font(names, size):
    for name in names:
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default()

def card():
    w, h = 1200, 630
    img = Image.new('RGB', (w, h), INK)
    d = ImageDraw.Draw(img)
    n = 4 * 300
    big = Image.new('RGB', (n, n), INK)
    big.paste(Image.new('RGB', (n, n), LIME), (0, 0), mark_mask(n))
    img.paste(big.resize((300, 300), Image.LANCZOS), (840, 165))
    bold = ['segoeuib.ttf', 'arialbd.ttf', 'DejaVuSans-Bold.ttf']
    regular = ['segoeui.ttf', 'arial.ttf', 'DejaVuSans.ttf']
    d.text((80, 90), 'Veilgate', font=font(bold, 44), fill=LIME)
    d.text((80, 220), 'Post-quantum encryption', font=font(bold, 66), fill=PAPER)
    d.text((80, 302), 'between the browser', font=font(bold, 66), fill=PAPER)
    d.text((80, 384), 'and your server', font=font(bold, 66), fill=PAPER)
    d.text((80, 520), 'Hybrid ML-KEM + AES-256-GCM  ·  Apache 2.0', font=font(regular, 28), fill=MUTED)
    img.save(os.path.join(OUT, 'og.png'), optimize=True)

for name, size, rounded in [('favicon-32.png', 32, True), ('apple-touch-icon.png', 180, False), ('icon-192.png', 192, True), ('icon-512.png', 512, True)]:
    icon(size, rounded).save(os.path.join(OUT, name), optimize=True)
card()
print('icons written to', os.path.normpath(OUT))
