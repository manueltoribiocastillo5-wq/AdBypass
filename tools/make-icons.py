#!/usr/bin/env python3
"""Generate every MuroCero PNG icon from a small vector description.

The mark is MuroCero's own: a clean silver shield with an open doorway cut out
of its base (MuroCero = zero wall) over a deep ink squircle with a cool rim
light and a small cyan dot. No Apple assets are copied.

Pure standard library (no Pillow / ImageMagick needed). Run from the repo root:

    python3 tools/make-icons.py
"""

from __future__ import annotations

import math
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EXTENSION_ICONS = ROOT / "MuroCeroExtension" / "Resources" / "icons"
APP_ICONSET = ROOT / "MuroCero" / "App" / "Assets.xcassets" / "AppIcon.appiconset"

INK_A = (20, 38, 62)
INK_B = (9, 20, 34)
INK_C = (9, 68, 66)
SHIELD_TOP = (255, 255, 255)
SHIELD_BOTTOM = (207, 228, 249)
CYAN = (90, 200, 250)

SHIELD = [
    (0.500, 0.140),
    (0.600, 0.170),
    (0.700, 0.205),
    (0.780, 0.240),
    (0.780, 0.460),
    (0.755, 0.580),
    (0.695, 0.690),
    (0.610, 0.790),
    (0.500, 0.860),
    (0.390, 0.790),
    (0.305, 0.690),
    (0.245, 0.580),
    (0.220, 0.460),
    (0.220, 0.240),
    (0.300, 0.205),
    (0.400, 0.170),
]


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def mix(a, b, t: float):
    return (lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t))


def inside_round_rect(x: float, y: float, x0: float, y0: float, x1: float, y1: float, r: float) -> bool:
    if x < x0 or x > x1 or y < y0 or y > y1:
        return False
    cx = min(max(x, x0 + r), x1 - r)
    cy = min(max(y, y0 + r), y1 - r)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r


def inside_polygon(x: float, y: float, points) -> bool:
    inside = False
    n = len(points)
    j = n - 1
    for i in range(n):
        xi, yi = points[i]
        xj, yj = points[j]
        if (yi > y) != (yj > y):
            x_cross = (xj - xi) * (y - yi) / (yj - yi) + xi
            if x < x_cross:
                inside = not inside
        j = i
    return inside


def inside_arch(x: float, y: float) -> bool:
    """Open doorway cut out from the shield base."""
    radius = 0.094
    top = 0.510
    if y >= top:
        return abs(x - 0.5) <= radius and y <= 0.87
    return (x - 0.5) ** 2 + (y - top) ** 2 <= radius * radius


def background(x: float, y: float):
    """Deep ink gradient with a soft cool glow and a teal corner."""
    t = min(1.0, max(0.0, (x * 0.45 + y * 0.72)))
    if t < 0.55:
        colour = mix(INK_A, INK_B, t / 0.55)
    else:
        colour = mix(INK_B, INK_C, (t - 0.55) / 0.45)
    d = math.hypot(x - 0.26, y - 0.16)
    glow = max(0.0, 1.0 - d / 0.72) ** 2 * 0.22
    colour = mix(colour, (86, 190, 235), glow)
    vignette = max(0.0, (y - 0.55) / 0.45) * 0.16
    colour = mix(colour, (3, 10, 18), vignette)
    return colour


def shield_sample(x: float, y: float):
    """Return (r, g, b, a) for the shield mark, or None outside it."""
    if inside_arch(x, y):
        return None
    if not inside_polygon(x, y, SHIELD):
        return None
    shade = max(0.0, min(1.0, (y - 0.14) / 0.72))
    colour = mix(SHIELD_TOP, SHIELD_BOTTOM, shade)
    # Subtle cool inner edge on the right side for depth.
    if abs(x - 0.5) > 0.20:
        colour = mix(colour, (147, 205, 245), 0.18)
    # Small cyan dot above the open doorway.
    if (x - 0.5) ** 2 + (y - 0.408) ** 2 <= 0.030 ** 2:
        colour = CYAN
    return (colour[0], colour[1], colour[2], 255.0)


def sample(x: float, y: float, opaque: bool):
    """Return (r, g, b, a) in 0..255 floats for one sample point."""
    if opaque:
        inside_bg = True
    else:
        inside_bg = inside_round_rect(x, y, 0.035, 0.035, 0.965, 0.965, 0.225)
    if not inside_bg:
        return (0.0, 0.0, 0.0, 0.0)

    colour = background(x, y)
    if not opaque and not inside_round_rect(x, y, 0.052, 0.052, 0.948, 0.948, 0.212):
        colour = mix(colour, (255, 255, 255), 0.18)

    mark = shield_sample(x, y)
    if mark is not None:
        colour = (mark[0], mark[1], mark[2])
    return (colour[0], colour[1], colour[2], 255.0)


def render(size: int, opaque: bool = False) -> bytes:
    """Render one icon. ``opaque`` fills the whole square (iOS App Store)."""
    grid = 4 if size <= 128 else (3 if size <= 512 else 2)
    rows = []
    for py in range(size):
        row = bytearray()
        for px in range(size):
            r = g = b = a = 0.0
            for sy in range(grid):
                y = (py + (sy + 0.5) / grid) / size
                for sx in range(grid):
                    x = (px + (sx + 0.5) / grid) / size
                    cr, cg, cb, ca = sample(x, y, opaque)
                    r += cr * ca
                    g += cg * ca
                    b += cb * ca
                    a += ca
            n = grid * grid
            alpha = a / n
            if alpha <= 0.0:
                row += b"\x00\x00\x00\x00"
            else:
                row += bytes(
                    (
                        int(min(255.0, r / a) + 0.5),
                        int(min(255.0, g / a) + 0.5),
                        int(min(255.0, b / a) + 0.5),
                        255 if opaque else int(min(255.0, alpha) + 0.5),
                    )
                )
        rows.append(bytes(row))

    raw = b"".join(b"\x00" + row for row in rows)

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    header = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


def write(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def main() -> None:
    cache: dict[tuple[int, bool], bytes] = {}

    def get(size: int, opaque: bool = False) -> bytes:
        key = (size, opaque)
        if key not in cache:
            cache[key] = render(size, opaque=opaque)
        return cache[key]

    # Safari Web Extension icons (the manifest references these names).
    for size in (16, 19, 32, 38, 48, 64, 96, 128, 256, 512):
        write(EXTENSION_ICONS / f"icon-{size}.png", get(size))

    # macOS app icon (rounded square with transparent corners).
    mac = {
        "icon_16x16.png": 16,
        "icon_16x16@2x.png": 32,
        "icon_32x32.png": 32,
        "icon_32x32@2x.png": 64,
        "icon_128x128.png": 128,
        "icon_128x128@2x.png": 256,
        "icon_256x256.png": 256,
        "icon_256x256@2x.png": 512,
        "icon_512x512.png": 512,
        "icon_512x512@2x.png": 1024,
    }
    for name, size in mac.items():
        write(APP_ICONSET / name, get(size))

    # iOS app icon (opaque, square: iOS applies the rounded mask itself).
    write(APP_ICONSET / "icon-ios-1024.png", get(1024, opaque=True))

    print(f"Icons written to {EXTENSION_ICONS} and {APP_ICONSET}")


if __name__ == "__main__":
    main()
