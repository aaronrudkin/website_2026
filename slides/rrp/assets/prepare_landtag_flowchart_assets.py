#!/usr/bin/env python3
"""Prepare flowchart PNGs for landtag_extraction_chart (quality + size)."""

from __future__ import annotations

import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
FLOWCHART_DIR = SCRIPT_DIR / "flowchart"

PCBD_PDF = FLOWCHART_DIR / "columnar_saxony-7-86-26_pcbd.pdf"
PCBD_PNG = FLOWCHART_DIR / "columnar_saxony-7-86-26_pcbd.png"
ANNOTATED_PNG = FLOWCHART_DIR / "figure_annotated_saxony-5-11.png"

# ~4× the ~59 px-wide display slot in the exported SVG (scale ≈ 0.099 on 600 px).
ANNOTATED_TARGET_WIDTH = 240
# Tall enough for crisp PCBD text in a ~97 px-wide cell (pdftocairo -scale-to width).
PCBD_TARGET_WIDTH = 1200


def run(cmd: list[str], *, cwd: Path | None = None) -> None:
    subprocess.run(cmd, check=True, cwd=cwd)


def rasterize_pcbd_png() -> None:
    if not PCBD_PDF.is_file():
        print(f"Skip PCBD rasterize: missing {PCBD_PDF}", file=sys.stderr)
        return

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        cropped = tmp_path / "pcbd_crop.pdf"
        out_prefix = tmp_path / "pcbd"

        run(["pdfcrop", str(PCBD_PDF), str(cropped)])
        run(
            [
                "pdftocairo",
                "-png",
                "-scale-to",
                str(PCBD_TARGET_WIDTH),
                str(cropped),
                str(out_prefix),
            ]
        )

        rendered = tmp_path / "pcbd-1.png"
        if not rendered.is_file():
            raise RuntimeError(f"pdftocairo did not produce {rendered}")

        if shutil.which("optipng"):
            run(["optipng", "-o7", "-quiet", str(rendered)])

        shutil.copy2(rendered, PCBD_PNG)
    print(f"Wrote {PCBD_PNG}")


def optimize_annotated_png() -> None:
    if not ANNOTATED_PNG.is_file():
        print(f"Skip annotated optimize: missing {ANNOTATED_PNG}", file=sys.stderr)
        return

    if not shutil.which("magick"):
        print("Skip annotated resize: magick not found", file=sys.stderr)
        return

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        resized = tmp_path / "annotated.png"
        run(
            [
                "magick",
                str(ANNOTATED_PNG),
                "-strip",
                "-filter",
                "Lanczos",
                "-resize",
                f"{ANNOTATED_TARGET_WIDTH}x",
                str(resized),
            ]
        )

        if shutil.which("optipng"):
            run(["optipng", "-o7", "-quiet", str(resized)])

        shutil.copy2(resized, ANNOTATED_PNG)
    print(f"Wrote {ANNOTATED_PNG}")


def main() -> None:
    rasterize_pcbd_png()
    optimize_annotated_png()


if __name__ == "__main__":
    main()
