"""Normalize source artwork and generate distinct fallback icons where needed."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[1]
SIZE = 256
FALLBACKS = {
    "AllPornComic": ("AP", "#71305f"),
    "BatCave": ("BC", "#263b64"),
    "DragonBallWiki": ("DB", "#d16b1f"),
    "TruyenTuoiTho": ("TT", "#8b3653"),
    "MiMi": ("MM", "#7751a0"),
    "VinaHentai": ("VH", "#a64b70"),
    "TruyenFull": ("TF", "#18765c"),
    "HentaiFox": ("HF", "#b44f2c"),
    "HentaiFoxTop": ("HT", "#7745a4"),
    "XaLoSach": ("XL", "#257b71"),
    "TruyenHH": ("HH", "#9c4c70"),
    "TruyenYY": ("YY", "#405ca1"),
}


def fallback(label, color):
    scale = 3
    size = SIZE * scale
    image = Image.new("RGBA", (size, size))
    draw = ImageDraw.Draw(image)
    rgb = tuple(int(color[i:i + 2], 16) for i in (1, 3, 5))
    for y in range(size):
        factor = 1.24 - 0.52 * y / size
        draw.line((0, y, size, y), fill=tuple(min(255, int(c * factor)) for c in rgb) + (255,))
    mask = Image.new("L", (size, size))
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius=52 * scale, fill=255)
    image.putalpha(mask)
    draw = ImageDraw.Draw(image)
    def box(values):
        return tuple(int(v * scale) for v in values)
    draw.rounded_rectangle(box((29, 33, 227, 223)), radius=28 * scale,
                           outline=(255, 255, 255, 85), width=2 * scale)
    draw.rounded_rectangle(box((43, 55, 213, 191)), radius=15 * scale,
                           fill=(20, 25, 41, 110))
    font_path = Path("C:/Windows/Fonts/segoeuib.ttf")
    font = ImageFont.truetype(str(font_path) if font_path.exists() else "DejaVuSans-Bold.ttf", 70 * scale)
    bounds = draw.textbbox((0, 0), label, font=font)
    x = (size - (bounds[2] - bounds[0])) / 2 - bounds[0]
    y = 122 * scale - (bounds[3] - bounds[1]) / 2 - bounds[1]
    draw.text((x, y), label, font=font, fill="white")
    draw.line(box((91, 205, 165, 205)), fill=(255, 255, 255, 180), width=3 * scale)
    return image.resize((SIZE, SIZE), Image.Resampling.LANCZOS)


for source in FALLBACKS:
    directory = ROOT / "src" / source / "static"
    directory.mkdir(parents=True, exist_ok=True)
    fallback(*FALLBACKS[source]).save(directory / "icon.png", format="PNG", optimize=True)

for icon in sorted((ROOT / "src").glob("*/static/icon.png")):
    source = icon.parents[1].name
    if source in FALLBACKS:
        image = fallback(*FALLBACKS[source])
    else:
        with Image.open(icon) as original:
            if original.format == "PNG" and original.size == (SIZE, SIZE):
                continue
            image = ImageOps.contain(original.convert("RGBA"), (SIZE, SIZE), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
        canvas.alpha_composite(image, ((SIZE - image.width) // 2, (SIZE - image.height) // 2))
        image = canvas
    image.save(icon, format="PNG", optimize=True)
    print(source)
