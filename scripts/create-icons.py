"""Code-drawn minimal geometric/organic Moxie app icon."""
from PIL import Image, ImageDraw
from pathlib import Path
import math

assets = Path(__file__).resolve().parents[1] / "assets"


def draw_leaf(size, angle_deg, color):
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    # Minimal leaf/petal polygon built from two intersecting arcs (oval rotated)
    cx, cy = size // 2, size // 2
    leaf = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ld = ImageDraw.Draw(leaf)
    ld.rounded_rectangle(
        (cx - 115, cy - 290, cx + 115, cy + 40),
        radius=115,
        fill=color,
    )
    rotated = leaf.rotate(angle_deg, resample=Image.Resampling.BICUBIC, center=(cx, cy + 40))
    layer.alpha_composite(rotated)
    return layer


def moxie_mark(background):
    size = 1024
    image = Image.new("RGBA", (size, size), background)
    draw = ImageDraw.Draw(image)
    # Subtle muted sage ring
    draw.ellipse((192, 192, 832, 832), outline="#D9D4B8", width=18)
    # Back muted sage leaf
    image.alpha_composite(draw_leaf(size, 32, "#C5C598"))
    # Front sage green leaf
    image.alpha_composite(draw_leaf(size, -32, "#8D9059"))
    # Centered warm cream sun orb
    draw = ImageDraw.Draw(image)
    draw.ellipse((422, 422, 602, 602), fill="#FAF6E6")
    # Small grounded deep-earth dot
    draw.ellipse((482, 482, 542, 542), fill="#654D3E")
    return image


moxie_mark("#F5EECD").convert("RGB").save(assets / "icon.png")
moxie_mark((0, 0, 0, 0)).save(assets / "adaptive-icon.png")
moxie_mark("#F5EECD").convert("RGB").save(assets / "splash-icon.png")
moxie_mark("#F5EECD").resize((64, 64), Image.Resampling.LANCZOS).save(assets / "favicon.png")
print("Created Moxie app icons.")
