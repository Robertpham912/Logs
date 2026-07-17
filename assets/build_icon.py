"""Generate Logs app icon + logo marks from the source logo.

Produces a premium rounded-square gradient icon with the white logo mark centered,
plus clean transparent black/white mark PNGs for use in the UI.
"""
from PIL import Image, ImageDraw

SRC = "/home/ubuntu/attachments/f94bf3ff-b410-4274-b812-6f85a19c0501/image.png"

C1 = (109, 94, 252)   # #6d5efc indigo
C2 = (192, 75, 230)   # #c04be6 violet/magenta


def extract_mark():
    """Return an RGBA image of the logo shapes (opaque) on transparent, trimmed."""
    im = Image.open(SRC).convert("L")
    w, h = im.size
    px = im.load()
    # alpha = how dark the pixel is; dotted bg is light -> ~0 alpha, shapes -> opaque
    mask = Image.new("L", (w, h), 0)
    mp = mask.load()
    for y in range(h):
        for x in range(w):
            v = px[x, y]
            mp[x, y] = 255 if v < 140 else 0
    bbox = mask.getbbox()
    return mask.crop(bbox)


def gradient(size):
    img = Image.new("RGB", (size, size))
    p = img.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * (size - 1))
            r = round(C1[0] + (C2[0] - C1[0]) * t)
            g = round(C1[1] + (C2[1] - C1[1]) * t)
            b = round(C1[2] + (C2[2] - C1[2]) * t)
            p[x, y] = (r, g, b)
    return img


def rounded_mask(size, radius):
    m = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(m)
    d.rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=255)
    return m


def build(size, radius, mark_frac=0.52):
    mark = extract_mark()
    bg = gradient(size).convert("RGBA")
    bg.putalpha(rounded_mask(size, radius))
    # scale mark to fraction of icon width, keep aspect
    mw, mh = mark.size
    target = int(size * mark_frac)
    scale = target / max(mw, mh)
    nw, nh = round(mw * scale), round(mh * scale)
    mark_r = mark.resize((nw, nh), Image.LANCZOS)
    white = Image.new("RGBA", (nw, nh), (255, 255, 255, 255))
    off = ((size - nw) // 2, (size - nh) // 2)
    bg.paste(white, off, mark_r)
    return bg


def main():
    icon512 = build(512, 118)
    icon512.save("icon.png")
    icon1024 = build(1024, 235)
    sizes = [16, 32, 48, 64, 128, 256]
    icon1024.save("icon.ico", sizes=[(s, s) for s in sizes])

    # clean transparent marks for the UI
    mark = extract_mark()
    m = 512
    scale = (m * 0.9) / max(mark.size)
    nw, nh = round(mark.size[0] * scale), round(mark.size[1] * scale)
    mr = mark.resize((nw, nh), Image.LANCZOS)
    for name, color in (("logo-mark.png", (17, 17, 17)),
                        ("logo-mark-white.png", (255, 255, 255))):
        canvas = Image.new("RGBA", (nw, nh), (0, 0, 0, 0))
        fill = Image.new("RGBA", (nw, nh), color + (255,))
        canvas.paste(fill, (0, 0), mr)
        canvas.save(name)
    print("center", icon512.getpixel((256, 256)))
    print("done")


if __name__ == "__main__":
    main()
