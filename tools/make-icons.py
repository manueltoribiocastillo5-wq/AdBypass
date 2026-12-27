#!/usr/bin/env python3
"""Generate every MuroCero PNG icon from a small vector description.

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

# Same palette as the in-app logo (icons.js).
BLUE_A = (10, 132, 255)
BLUE_B = (94, 92, 230)
SHELL_A = (52, 199, 255)
SHELL_B = (118, 100, 255)
WHITE = (255, 255, 255)
BAR_A = (10, 132, 255)
BAR_B = (59, 130, 246)

SHIELD = [
    (0.500, 0.185),
    (0.575, 0.198),
    (0.640, 0.220),
    (0.690, 0.250),
    (0.690, 0.455),
    (0.678, 0.550),
    (0.642, 0.648),
    (0.580, 0.728),
    (0.500, 0.805),
    (0.420, 0.728),
    (0.358, 0.648),
    (0.322, 0.550),
    (0.310, 0.455),
    (0.310, 0.250),
    (0.360, 0.220),
    (0.425, 0.198),
]

BARS_REGULAR = [
    (0.405, 0.342, 0.595, 0.386),
    (0.405, 0.434, 0.595, 0.478),
    (0.405, 0.526, 0.595, 0.570),
]
BARS_SMALL = [
    (0.400, 0.352, 0.600, 0.422),
    (0.400, 0.500, 0.600, 0.570),
]


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def mix(a, b, t: float):
    return (
        lerp(a[0], b[0], t),
        lerp(a[1], b[1], t),
        lerp(a[2], b[2], t),
    )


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


def background(x: float, y: float):
    """Blue-violet gradient with a soft highlight in the upper left."""
    t = min(1.0, max(0.0, (x * 0.45 + y * 0.75)))
    colour = mix(BLUE_A, BLUE_B, t)
    # Soft radial highlight around (0.22, 0.14).
    d = math.hypot(x - 0.22, y - 0.14)
    glow = max(0.0, 1.0 - d / 0.75) ** 2 * 0.24
    colour = mix(colour, SHELL_A, glow)
    # Gentle bottom vignette for depth.
    vignette = max(0.0, (y - 0.55) / 0.45) * 0.18
    colour = mix(colour, (20, 28, 90), vignette)
    return colour


def sample(x: float, y: float, ss: int):
    """Return (r, g, b, a) in 0..255 floats for one sample point."""
    rounded_bg = inside_round_rect(x, y, 0.035, 0.035, 0.965, 0.965, 0.225)
    if not rounded_bg:
        return (0.0, 0.0, 0.0, 0.0)

    colour = background(x, y)

    # A very subtle inner edge highlight.
    if not inside_round_rect(x, y, 0.052, 0.052, 0.948, 0.948, 0.212):
        colour = mix(colour, WHITE, 0.16)

    if inside_polygon(x, y, SHIELD):
        # White shield with a faint cool gradient.
        colour = mix(WHITE, (226, 240, 255), max(0.0, min(1.0, (y - 0.2) / 0.6)) * 0.55)
        bars = BARS_SMALL if ss else BARS_REGULAR
        for x0, y0, x1, y1 in bars:
            r = (y1 - y0) / 2
            if inside_round_rect(x, y, x0, y0, x1, y1, r):
                bt = max(0.0, min(1.0, (x - x0) / (x1 - x0)))
                colour = mix(BAR_A, BAR_B, bt)
                break
    return (colour[0], colour[1], colour[2], 255.0)


def render(size: int, opaque: bool = False) -> bytes:
    """Render one icon. ``opaque`` fills the whole square (iOS App Store)."""
    # Supersampling grid per pixel: plenty for edges, still quick in pure Python.
    grid = 4 if size <= 128 else (3 if size <= 512 else 2)
    small_bars = 1 if size <= 32 else 0
    rows = []
    for py in range(size):
        row = bytearray()
        for px in range(size):
            if opaque:
                r = g = b = 0.0
                for sy in range(grid):
                    y = (py + (sy + 0.5) / grid) / size
                    for sx in range(grid):
                        x = (px + (sx + 0.5) / grid) / size
                        cr, cg, cb, _ = sample_unclipped(x, y, small_bars)
                        r += cr
                        g += cg
                        b += cb
                n = grid * grid
                row += bytes((int(r / n + 0.5), int(g / n + 0.5), int(b / n + 0.5), 255))
            else:
                r = g = b = a = 0.0
                for sy in range(grid):
                    y = (py + (sy + 0.5) / grid) / size
                    for sx in range(grid):
                        x = (px + (sx + 0.5) / grid) / size
                        cr, cg, cb, ca = sample(x, y, small_bars)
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
                            int(alpha + 0.5),
                        )
                    )
        rows.append(bytes(row))

    raw = b"".join(b"\x00" + row for row in rows)

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    header = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


def sample_unclipped(x: float, y: float, small_bars: int):
    """Like sample(), but the background fills the entire square (iOS icon)."""
    colour = background(x, y)
    if inside_polygon(x, y, SHIELD):
        colour = mix(WHITE, (226, 240, 255), max(0.0, min(1.0, (y - 0.2) / 0.6)) * 0.55)
        bars = BARS_SMALL if small_bars else BARS_REGULAR
        for x0, y0, x1, y1 in bars:
            r = (y1 - y0) / 2
            if inside_round_rect(x, y, x0, y0, x1, y1, r):
                bt = max(0.0, min(1.0, (x - x0) / (x1 - x0)))
                colour = mix(BAR_A, BAR_B, bt)
                break
    return (colour[0], colour[1], colour[2], 255.0)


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
