import sys, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

U = '/mnt/user-data/uploads/'
OUT = '/home/claude/shots/out/'
F = '/usr/share/fonts/opentype/inter/'
DEEP, PRIM = (20, 120, 212), (60, 175, 246)

# (file, crop spec, TR caption, EN caption)
# crop: list of (y0, y1) bands concatenated vertically (drops status bar, ad banner, system nav)
SHOTS = [
    ('b2035756', [(75, 1520)], 'Her gün tek soru.\nDünya nasıl cevapladı, gör.', 'One question a day.\nSee how the world answers.'),
    ('e09a424f', [(75, 1520)], 'Ülkeleri haritada\nkarşılaştır', 'Compare countries\non the world map'),
    ('1a8129d0', [(75, 1520)], 'Cevapları oku,\nbeğen ve paylaş', 'Read, like and\nshare answers'),
    ('6ce2fe0d', [(75, 1206), (1432, 1520)], 'Serini koru,\nrozetleri topla', 'Keep your streak,\ncollect badges'),
    ('6b350f13', [(75, 1206), (1432, 1520)], 'Sıralamada\nyerini al', 'Climb the\nleaderboard'),
    ('4afd0d3b', [(75, 1517)], 'Gizliliğin\nsenin kontrolünde', 'Your privacy,\nyour control'),
]


def crop(fid, bands):
    src = '/home/claude/shots/src/' + fid + '-image.jpg'
    im = Image.open(src if os.path.exists(src) else U + fid + '-image.jpg').convert('RGB')
    parts = [im.crop((0, a, im.width, b)) for a, b in bands]
    h = sum(p.height for p in parts)
    out = Image.new('RGB', (im.width, h), (246, 248, 251))
    y = 0
    for p in parts:
        out.paste(p, (0, y)); y += p.height
    return out


def gradient(w, h):
    g = Image.new('RGB', (w, h))
    d = ImageDraw.Draw(g)
    for y in range(h):
        t = y / h
        d.line([(0, y), (w, y)], fill=tuple(int(DEEP[i] + (PRIM[i] - DEEP[i]) * t) for i in range(3)))
    return g


def compose(shot, caption, W, H):
    canvas = gradient(W, H)
    d = ImageDraw.Draw(canvas)
    fs = int(W * 0.072)
    lines = caption.split('\n')
    while True:
        font = ImageFont.truetype(F + 'Inter-ExtraBold.otf', fs)
        if max(d.textlength(l, font=font) for l in lines) <= W * 0.86: break
        fs -= 4
    top = int(H * 0.055)
    for i, ln in enumerate(lines):
        tw = d.textlength(ln, font=font)
        d.text(((W - tw) / 2, top + i * fs * 1.2), ln, font=font, fill='white')
    cap_bottom = top + len(lines) * fs * 1.2 + int(H * 0.03)
    # phone-style card
    avail_h = int(H - cap_bottom - H * 0.035)
    sw = int(W * 0.82)
    sh = int(shot.height * sw / shot.width)
    if sh > avail_h:
        sh = avail_h; sw = int(shot.width * sh / shot.height)
    s = shot.resize((sw, sh), Image.LANCZOS)
    r = int(sw * 0.06)
    pad = int(sw * 0.025)
    fx, fy = (W - sw) // 2 - pad, int(cap_bottom + (avail_h - sh) / 2)
    frame = Image.new('RGBA', (sw + 2 * pad, sh + 2 * pad), (0, 0, 0, 0))
    ImageDraw.Draw(frame).rounded_rectangle([0, 0, frame.width - 1, frame.height - 1], radius=r + pad, fill=(17, 24, 39, 255))
    shadow = Image.new('RGBA', canvas.size, (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle([fx + 10, fy + 24, fx + frame.width + 10, fy + frame.height + 24], radius=r + pad, fill=(0, 0, 0, 90))
    shadow = shadow.filter(ImageFilter.GaussianBlur(30))
    canvas = Image.alpha_composite(canvas.convert('RGBA'), shadow)
    canvas.alpha_composite(frame, (fx, fy))
    mask = Image.new('L', (sw, sh), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, sw - 1, sh - 1], radius=r, fill=255)
    canvas.paste(s, (fx + pad, fy + pad), mask)
    return canvas.convert('RGB')


EN_SHOTS = [
    ('a77a1f83', [(75, 1520)], 'One question a day.\nSee how the world answers.'),
    ('76a5b130', [(75, 1520)], 'Compare countries\non the world map'),
    ('3b6afac8', [(75, 1206), (1432, 1520)], 'Keep your streak,\ncollect badges'),
    ('780a18c3', [(75, 1206), (1432, 1520)], 'Climb the\nleaderboard'),
    ('a73bab75', [(75, 1517)], 'Your privacy,\nyour control'),
]
SIZES = {'appstore-6.9': (1320, 2868), 'play-phone': (1080, 2160)}
for n, (fid, bands, tr, en) in enumerate(SHOTS, 1):
    shot = crop(fid, bands)
    shot.save(f'{OUT}raw-{n}.png')
    for key, (W, H) in SIZES.items():
        for lang, cap in (('tr', tr),):
            compose(shot, cap, W, H).save(f'{OUT}{key}-{lang}-{n}.png', optimize=True)
import os
for f in os.listdir(OUT):
    if '-en-' in f: os.remove(OUT + f)
for n, (fid, bands, cap) in enumerate(EN_SHOTS, 1):
    shot = crop(fid, bands)
    for key, (W, H) in SIZES.items():
        compose(shot, cap, W, H).save(f'{OUT}{key}-en-{n}.png', optimize=True)
print('done')
