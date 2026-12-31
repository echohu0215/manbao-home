#!/usr/bin/env python3
"""Assemble the runtime-only static site in dist/ for public hosting."""

from __future__ import annotations

import shutil
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
RUNTIME_FILES = [
    "index.html",
    "styles.css",
    "app.js",
    "sw.js",
    "manifest.webmanifest",
]
RUNTIME_DIRS = ["assets", "data"]


def main() -> None:
    if DIST.parent != ROOT or DIST.name != "dist":
        raise RuntimeError("Refusing to clean an unexpected dist path")
    if DIST.exists():
        shutil.rmtree(DIST)
    DIST.mkdir()

    for name in RUNTIME_FILES:
        source = ROOT / name
        if not source.is_file():
            raise FileNotFoundError(source)
        shutil.copy2(source, DIST / name)

    for name in RUNTIME_DIRS:
        source = ROOT / name
        if not source.is_dir():
            raise FileNotFoundError(source)
        shutil.copytree(
            source,
            DIST / name,
            ignore=shutil.ignore_patterns(".DS_Store", "*.pyc", "__pycache__"),
        )

    files = [path for path in DIST.rglob("*") if path.is_file()]
    total = sum(path.stat().st_size for path in files)
    print(f"Built {DIST}")
    print(f"{len(files)} files · {total / 1024 / 1024:.2f} MiB")


if __name__ == "__main__":
    main()
