#!/usr/bin/env python3
"""Draws the app's .anim files. Standard library only: python3 scripts/make_animations.py

Format: https://github.com/busy-app/busybar-firmware/blob/dev/lib/anim_file/anim_file_format.h
A frame is a full picture at the start of a section, otherwise a bitmap of the changed pixels
followed by their new values.
"""

import struct
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "src" / "animations"
CLEAR = (0, 0, 0, 0)
BGRA8888 = 2
HEADER = struct.Struct("<8sBBBBHHBBIIII")
RAW, FULL_MASK, BITMAP_MASK = 0, 1 << 4, 4 << 4


def write(name, width, height, fps, sections):
    """sections: {name: [frame, ...]}, a frame being width*height RGBA tuples."""
    frames, table, starts = [], [], set()
    for title, part in sections.items():
        starts.add(len(frames))
        table.append((title, len(frames), len(frames) + len(part) - 1))
        frames += part
    table.insert(0, ("default", 0, len(frames) - 1))

    encoded, max_mask, max_pixels, last = [], 0, 0, None
    for i, frame in enumerate(frames):
        changed = [i in starts or px != last[k] for k, px in enumerate(frame)]
        pixels = b"".join(bytes((b, g, r, a)) for (r, g, b, a), new in zip(frame, changed) if new)
        mask, kind = b"", FULL_MASK
        if not all(changed):
            kind = BITMAP_MASK
            bits = "".join("1" if new else "0" for new in changed)
            mask = bytes(int(bits[k : k + 8].ljust(8, "0"), 2) for k in range(0, len(bits), 8))
        mask_bits = len(frame) if mask else 0
        encoded.append(struct.pack("<BHH", RAW | kind, mask_bits, len(pixels)) + mask + pixels)
        max_mask, max_pixels, last = max(max_mask, mask_bits), max(max_pixels, len(pixels)), frame

    sections_len = sum(12 + len(title) + 1 for title, _, _ in table)
    offsets, at = [], HEADER.size + sections_len
    for data in encoded:
        offsets.append(at)
        at += len(data)

    header = HEADER.pack(b"bicycle1", 0, width, height, BGRA8888, max_mask, max_pixels,
                         fps, 0, sections_len, sum(map(len, encoded)), len(table), len(encoded))
    body = b"".join(struct.pack("<III", a, b, offsets[a]) + title.encode() + b"\0" for title, a, b in table)
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f"{name}.anim").write_bytes(header + body + b"".join(encoded))


# --- the alert -------------------------------------------------------------------------------

W, H, FPS, FRAMES = 72, 16, 30, 90
# Covered from frame 24 (0.8 s) to 74 (2.5 s): the app changes the text in that window, at 1 s.
COVERED, OPENING = 24, 74
RED, DARK, WHITE, BLACK = (255, 40, 24, 255), (60, 0, 0, 255), (255, 255, 255, 255), (0, 0, 0, 255)

TRIANGLE = [
    ".....#.....",
    "....###....",
    "....###....",
    "...##.##...",
    "...##.##...",
    "..###.###..",
    "..###.###..",
    ".#########.",
    ".####.####.",
    "###########",
]
LETTERS = {
    "E": ["####", "#...", "#...", "###.", "#...", "#...", "####"],
    "X": ["#..#", "#..#", ".##.", ".##.", ".##.", "#..#", "#..#"],
    "P": ["###.", "#..#", "#..#", "###.", "#...", "#...", "#..."],
    "L": ["#...", "#...", "#...", "#...", "#...", "#...", "####"],
    "O": [".##.", "#..#", "#..#", "#..#", "#..#", "#..#", ".##."],
    "I": ["#", "#", "#", "#", "#", "#", "#"],
    "T": ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
    "D": ["###.", "#..#", "#..#", "#..#", "#..#", "#..#", "###."],
}


def stamp(grid, rows, left, top, ink):
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch == "#" and 0 <= left + x < W:
                grid[top + y][left + x] = ink


def card(i):
    """Warning triangle and EXPLOITED on a background that pulses twice."""
    bright = (i - COVERED) // 8 % 2 == 0 and i < COVERED + 32
    grid = [[RED if bright else BLACK] * W for _ in range(H)]
    ink = WHITE if bright else RED
    if not bright:
        for x in range(W):
            grid[0][x] = grid[H - 1][x] = DARK
    stamp(grid, TRIANGLE, 3, 3, ink)
    left = 18
    for ch in "EXPLOITED":
        stamp(grid, LETTERS[ch], left, 5, WHITE)
        left += len(LETTERS[ch][0]) + 1
    return grid


def alert():
    frames = []
    for i in range(FRAMES):
        # Hazard stripes close in from both edges, then the card opens from the middle.
        grid = card(i)
        for x in range(W):
            edge = min(x, W - 1 - x)
            for y in range(H):
                if i < COVERED:
                    reach = (i + 1) * (W // 2) / (COVERED - 4)
                    if edge >= reach:
                        grid[y][x] = CLEAR
                    else:
                        grid[y][x] = RED if (x + y + i) // 4 % 2 else BLACK
                elif i >= OPENING:
                    gap = (i - OPENING + 1) * (W // 2) / (FRAMES - OPENING)
                    if W // 2 - 1 - edge < gap:
                        grid[y][x] = CLEAR
        frames.append([px for row in grid for px in row])
    return frames


write("alert", W, H, FPS, {"alert": alert()})
