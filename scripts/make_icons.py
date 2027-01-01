#!/usr/bin/env python3
"""Draws the app's menu icons. Needs Pillow: python3 scripts/make_icons.py"""

from pathlib import Path

from PIL import Image

OUT = Path(__file__).resolve().parent.parent / "src" / "appmeta"
FRONT = ["...##...", "...##...", "..#WW#..", "..#WW#..", ".##WW##.", ".######.", "###WW###", "########"]
BACK = [
    ".....#.....", "....###....", "....###....", "...##.##...", "...##.##...", "..###.###..",
    "..###.###..", ".#########.", ".####.####.", "###########", "...........",
]
INK = {".": (0, 0, 0, 0), "#": (255, 48, 32, 255), "W": (255, 255, 255, 255)}


def save(name, rows, ink, mode):
    image = Image.new("RGBA", (len(rows[0]), len(rows)))
    image.putdata([ink[ch] for row in rows for ch in row])
    image.convert(mode).save(OUT / name)


save("icon_front_8x8.png", FRONT, INK, "RGBA")
save("icon_back_11x11.png", BACK, {**INK, "#": (255, 255, 255, 255)}, "RGBA")
