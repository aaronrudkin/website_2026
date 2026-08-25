#!/usr/bin/env bash
# Export standalone TikZ cell icons to assets/flowchart/*.svg
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FLOWCHART_DIR="${SCRIPT_DIR}/flowchart"
SOURCE_TEX="${SCRIPT_DIR}/landtag_extraction_chart.tex"
ICONS_TEX="${SCRIPT_DIR}/landtag_flowchart_icons.tex"

if [[ ! -f "${SOURCE_TEX}" ]]; then
  echo "Missing ${SOURCE_TEX}" >&2
  exit 1
fi

# Build shared icon macros from the main chart (icon commands only).
python3 - "${SOURCE_TEX}" "${ICONS_TEX}" <<'PY'
import sys
from pathlib import Path

source = Path(sys.argv[1]).read_text(encoding="utf-8").splitlines()
out = Path(sys.argv[2])

# Line ranges are 1-indexed in the chart source (inclusive end).
ranges = [
    (109, 124),   # colors + LTF helpers
    (250, 275),   # presiding histogram
    (456, 555),   # interruptions
    (556, 601),   # autolookup
    (602, 623),   # speaker stack
    (624, 655),   # page grid
    (656, 660),   # para colors
    (664, 738),   # trim page
    (739, 846),   # speaker page + parabola
    (849, 906),   # page log
    (907, 959),   # page paragraphs
    (1014, 1058), # csv outputs
]

chunks: list[str] = []
for start, end in ranges:
    chunks.extend(source[start - 1 : end])

scrape_tikz = source[127:154]  # tikzpicture inside landtagflowboxscrape lrbox
scrape_spokes_tikz = source[158:176]  # tikzpicture inside landtagflowboxscrapehtml lrbox
scrape_macro = (
    "\\newcommand{\\landtagflowscrapefull}{%\n"
    + "\n".join(scrape_tikz)
    + "\n}\n"
)
scrape_spokes_macro = (
    "\\newcommand{\\landtagflowscrapehtml}{%\n"
    + "\n".join(scrape_spokes_tikz)
    + "\n}\n"
)

body = "\n".join(chunks) + "\n" + scrape_macro + scrape_spokes_macro
out.write_text(body, encoding="utf-8")
print(f"Wrote {out}")
PY

WORK_DIR="${SCRIPT_DIR}/.icon_build"
rm -rf "${WORK_DIR}"
mkdir -p "${WORK_DIR}"
ln -sf "${FLOWCHART_DIR}" "${WORK_DIR}/flowchart"
ln -sf "${ICONS_TEX}" "${WORK_DIR}/landtag_flowchart_icons.tex"

PREAMBLE='\\usepackage[T1]{fontenc}
\\usepackage[margin=0pt]{geometry}
\\pagestyle{empty}
\\usepackage{tikz}
\\usetikzlibrary{calc,arrows.meta,positioning}
\\usepackage{graphicx}
\\usepackage{xcolor}
\\graphicspath{{flowchart/}}
\\newif\\ifLandtagFlowHtmlOverlay
\\providecommand{\\landtagflowspeakerportrait}{flowchart/example_portrait_misc.png}
\\providecommand{\\landtagflowautolookupportrait}{flowchart/example_portrait2.png}
\\providecommand{\\landtagflowsearchglass}{flowchart/search_glass.png}
\\providecommand{\\landtagflowflagbw}{flowchart/flag_bw.png}
\\providecommand{\\landtagflowflagberlin}{flowchart/flag_berlin.png}
\\providecommand{\\landtagflowflagsaxonyanhalt}{flowchart/flag_saxony_anhalt.png}
\\providecommand{\\landtagflowflaghamburg}{flowchart/flag_hamburg.png}
\\providecommand{\\landtagflowflaglowersaxony}{flowchart/flag_lower_saxony.png}
\\providecommand{\\landtagflowflagnrw}{flowchart/flag_nrw.png}
\\providecommand{\\landtagflowflagrhineland}{flowchart/flag_rhineland_palatinate.png}
\\providecommand{\\landtagflowflagsh}{flowchart/flag_schleswig_holstein.png}
\\newif\\ifLandtagFlowTightIcon
\\LandtagFlowTightIconfalse
\\newif\\ifLandtagFlowParabolaOnly
\\LandtagFlowParabolaOnlyfalse
\\input{landtag_flowchart_icons.tex}'

write_icon_tex() {
  local tex="$1"
  local body="$2"
  {
    printf '%s\n' '\documentclass{article}'
    printf '%s\n' "$PREAMBLE" | sed 's/\\\\/\\/g'
    printf '%s\n' '\begin{document}'
    printf '%s\n' "\\noindent\\hbox{${body}}"
    printf '%s\n' '\end{document}'
  } >"${tex}"
}

crop_pdf() {
  local in="$1" out="$2"
  if command -v pdfcrop >/dev/null 2>&1; then
    pdfcrop "${in}" "${out}" >/dev/null 2>&1
  else
    cp "${in}" "${out}"
  fi
}

convert_pdf_to_svg() {
  local pdf_path="$1"
  local svg_path="$2"
  if command -v pdf2svg >/dev/null 2>&1; then
    pdf2svg "${pdf_path}" "${svg_path}"
  elif command -v pdftocairo >/dev/null 2>&1; then
    pdftocairo -svg "${pdf_path}" "${svg_path}"
  else
    echo "Need pdf2svg or pdftocairo" >&2
    return 1
  fi
}

compile_icon() {
  local name="$1"
  local body="$2"
  local tex="${WORK_DIR}/${name}.tex"
  local pdf="${WORK_DIR}/${name}.pdf"
  local cropped="${WORK_DIR}/${name}-crop.pdf"
  local svg="${FLOWCHART_DIR}/${name}.svg"

  write_icon_tex "${tex}" "${body}"

  pdflatex -interaction=nonstopmode -halt-on-error -output-directory="${WORK_DIR}" "${tex}" >/dev/null

  if command -v pdf2svg >/dev/null 2>&1; then
    crop_pdf "${pdf}" "${cropped}"
    convert_pdf_to_svg "${cropped}" "${svg}"
  elif command -v pdftocairo >/dev/null 2>&1; then
    crop_pdf "${pdf}" "${cropped}"
    convert_pdf_to_svg "${cropped}" "${svg}"
  else
    echo "Need pdf2svg or pdftocairo" >&2
    return 1
  fi
  echo "  ${svg}"
}

echo "Exporting flowchart icons..."
compile_icon "icon_spokes" "\\landtagflowscrapehtml"
compile_icon "icon_speaker_core" "\\LandtagFlowTightIcontrue\\LandtagFlowHtmlOverlaytrue\\landtagflowspeakerid"
compile_icon "icon_speaker_parabola" "\\LandtagFlowParabolaOnlytrue\\landtagflowspeakerid"
compile_icon "icon_speaker_stack" "\\landtagflowspeakeridstack"
compile_icon "icon_grid" "\\landtagflowgrid"
compile_icon "icon_trim" "\\landtagflowtrimpage"
compile_icon "icon_page_paragraphs" "\\landtagflowpageparagraphs"
compile_icon "icon_page_log" "\\landtagflowpagelog"
compile_icon "icon_interruptions" "\\landtagflowinterruptions"
compile_icon "icon_presiding_hist" "\\LandtagFlowTightIcontrue\\LandtagFlowHtmlOverlaytrue\\landtagflowpresidinghist"
compile_icon "icon_csv" "\\landtagflowcsviconoutputs"
echo "Done."
