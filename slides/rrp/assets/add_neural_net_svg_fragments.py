#!/usr/bin/env python3
from __future__ import annotations

import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

SVG_NS = "http://www.w3.org/2000/svg"
XLINK_NS = "http://www.w3.org/1999/xlink"
ET.register_namespace("", SVG_NS)
ET.register_namespace("xlink", XLINK_NS)

INPUT_FILL = "rgb(69.999695%, 69.999695%, 100%)"
GREEN_FILL = "rgb(69.999695%, 100%, 69.999695%)"
TEAL_FILL = "rgb(69.999695%, 84.999084%, 84.999084%)"
ORANGE_FILL = "rgb(100%, 84.999084%, 69.999695%)"
CYAN_FILL = "rgb(70.001221%, 90.351868%, 98.118591%)"
PURPLE_FILL = "rgb(92.498779%, 69.999695%, 77.49939%)"

FRAGMENT_NAMES = {
    0: "nn-fragment-input",
    1: "nn-fragment-hidden",
    2: "nn-fragment-connections",
    3: "nn-fragment-output",
}


def local_tag(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def element_text(elem: ET.Element) -> str:
    return ET.tostring(elem, encoding="unicode")


def min_use_x(elem: ET.Element) -> float | None:
    xs: list[float] = []
    for child in elem.iter():
        if local_tag(child.tag) != "use":
            continue
        x = child.attrib.get("x") or child.attrib.get(f"{{{SVG_NS}}}x")
        if x is not None:
            xs.append(float(x))
    return min(xs) if xs else None


def transform_tx(elem: ET.Element) -> float | None:
    transform = elem.attrib.get("transform", "")
    match = re.search(
        r"matrix\(\s*[-\d.eE+]+\s*,\s*[-\d.eE+]+\s*,\s*[-\d.eE+]+\s*,\s*[-\d.eE+]+\s*,\s*([-\d.eE+]+)\s*,",
        transform,
    )
    return float(match.group(1)) if match else None


def path_local_x(path_d: str) -> float | None:
    match = re.search(r"M\s+([-\d.]+)", path_d)
    return float(match.group(1)) if match else None


def is_z_logit_box(path_d: str) -> bool:
    return "291.814031" in path_d and "259.083562" in path_d


def classify_path(elem: ET.Element) -> int:
    fill = elem.attrib.get("fill", "")
    stroke = elem.attrib.get("stroke", "")
    stroke_opacity = elem.attrib.get("stroke-opacity", "")
    stroke_width = elem.attrib.get("stroke-width", "")
    path_d = elem.attrib.get("d", "")

    if stroke == "rgb(100%, 0%, 0%)":
        return 2

    if stroke_opacity == "0.5":
        return 2

    if fill == INPUT_FILL:
        return 0
    if fill in {GREEN_FILL, TEAL_FILL, ORANGE_FILL, CYAN_FILL}:
        return 1
    if fill == PURPLE_FILL:
        return 3

    if fill == "none" and stroke_opacity == "1":
        local_x = path_local_x(path_d)
        tx = transform_tx(elem)

        if is_z_logit_box(path_d):
            return 1

        if stroke_width == "0.79701":
            if local_x is not None and local_x < 0:
                return 0
            if local_x is not None and local_x < 200:
                return 1
            return 3

        if tx is not None and tx >= 300:
            return 3

        if local_x is not None:
            if local_x < 70:
                return 0
            if local_x < 250:
                return 1
            return 3

        return 1

    return 1


def classify_group(elem: ET.Element) -> int:
    min_x = min_use_x(elem)
    if min_x is None:
        return 1

    if min_x < 40:
        return 0
    if min_x < 320:
        return 1
    return 3


def classify_element(elem: ET.Element) -> int:
    tag = local_tag(elem.tag)
    if tag == "path":
        return classify_path(elem)
    if tag == "g":
        return classify_group(elem)
    return 1


def add_fragments(source_svg: Path, output_svg: Path, output_html: Path | None = None) -> None:
    tree = ET.parse(source_svg)
    root = tree.getroot()

    defs = root.find(f"{{{SVG_NS}}}defs")
    content_nodes = [child for child in list(root) if child is not defs]

    layers: dict[int, list[ET.Element]] = {0: [], 1: [], 2: [], 3: []}
    for node in content_nodes:
        fragment_idx = classify_element(node)
        layers[fragment_idx].append(node)

    for node in content_nodes:
        root.remove(node)

    for fragment_idx in range(4):
        group = ET.Element(
            "g",
            {
                "id": FRAGMENT_NAMES[fragment_idx],
                "class": "fragment",
                "data-fragment-index": str(fragment_idx),
            },
        )
        for node in layers[fragment_idx]:
            group.append(node)
        root.append(group)

    tree.write(output_svg, encoding="unicode", xml_declaration=True)

    if output_html is not None:
        svg_markup = output_svg.read_text(encoding="utf-8")
        svg_markup = re.sub(r"<\?xml[^?]*\?>\s*", "", svg_markup, count=1)
        output_html.write_text(
            '<div class="neural-network-3-figure">\n'
            f'{svg_markup.rstrip()}\n'
            "</div>\n",
            encoding="utf-8",
        )


def main() -> int:
    script_dir = Path(__file__).resolve().parent
    source = Path(sys.argv[1]) if len(sys.argv) > 1 else script_dir / "figures/neural_network_3_architecture.svg"
    output = Path(sys.argv[2]) if len(sys.argv) > 2 else script_dir / "figures/neural_network_3_architecture_fragments.svg"
    output_html = script_dir / "neural_network_3_figure.html"

    if not source.exists():
        print(f"Missing source SVG: {source}", file=sys.stderr)
        return 1

    add_fragments(source, output, output_html)
    print(f"Wrote {output}")
    print(f"Wrote {output_html}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
