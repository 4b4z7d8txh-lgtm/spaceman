#!/usr/bin/env python3
"""Turn the pictures made by shoot.cjs into the small WebP files the game loads.

    python3 tools/cards/pack.py [folder with PNG files]

Needs Pillow. Writes public/cards/<card id>.webp at 600 x 750 and lists any card without a picture.
Files named globe_<world>.png become the star map pictures in public/worlds.
"""
import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SOURCE = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "tools" / "cards" / "out"
TARGET = ROOT / "public" / "cards"
SIZE = (600, 750)
LIMIT = 46 * 1024  # bytes: finer pictures get a lower quality setting


def pack(source: Path, target: Path) -> int:
    with Image.open(source) as picture:
        small = picture.convert("RGB").resize(SIZE, Image.LANCZOS)
    for quality in (86, 82, 78, 73, 68, 62, 56, 50):
        small.save(target, "WEBP", quality=quality, method=6)
        if target.stat().st_size <= LIMIT:
            break
    return target.stat().st_size


def pack_globe(source: Path) -> None:
    """The dark around a globe becomes transparent, so that it can stand on any background."""
    with Image.open(source) as picture:
        black = picture.convert("RGB").point(lambda v: min(255, max(0, round((v - 5) * 1.02))))  # grain floor to true black
    small = black.resize((400, 400), Image.LANCZOS)
    pixels = small.tobytes()
    clear = bytearray()
    for i in range(0, len(pixels), 3):
        r, g, b = pixels[i : i + 3]
        solid = min(255, 10 * max(r, g, b))  # faint light fades out by transparency instead of brightness
        clear += bytes((r * 255 // solid, g * 255 // solid, b * 255 // solid, solid)) if solid else bytes(4)
    target = ROOT / "public" / "worlds" / f"{source.stem[6:]}.webp"
    Image.frombytes("RGBA", small.size, bytes(clear)).save(target, "WEBP", quality=86, alpha_quality=85, method=6)


def main() -> None:
    for globe in SOURCE.glob("globe_*.png"):
        pack_globe(globe)
    worlds = json.loads((ROOT / "public" / "data" / "planets.json").read_text("utf8"))["worlds"]
    worlds = worlds.values() if isinstance(worlds, dict) else worlds
    ids = [card["id"] for world in worlds for card in world["cards"]]
    TARGET.mkdir(parents=True, exist_ok=True)
    total, packed, missing = 0, 0, []
    for card in ids:
        source, target = SOURCE / f"{card}.png", TARGET / f"{card}.webp"
        if source.exists():
            total += pack(source, target)
            packed += 1
        elif not target.exists():
            missing.append(card)
    for old in TARGET.glob("*.webp"):
        if old.stem not in ids:
            old.unlink()
            print("removed", old.name)
    print(f"{packed} pictures packed, {total / 1024:.0f} KB, {total / 1024 / max(1, packed):.0f} KB each")
    if missing:
        print("no picture yet:", ", ".join(missing))


if __name__ == "__main__":
    main()
