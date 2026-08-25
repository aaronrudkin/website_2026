#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SOURCE_TEX="${SCRIPT_DIR}/landtag_extraction_chart.tex"
OUTPUT_DIR="${SCRIPT_DIR}/figures"
OUTPUT_BASENAME="landtag_extraction_chart"
OUTPUT_PDF="${OUTPUT_DIR}/${OUTPUT_BASENAME}.pdf"
OUTPUT_SVG="${OUTPUT_DIR}/${OUTPUT_BASENAME}.svg"

if [[ ! -f "${SOURCE_TEX}" ]]; then
  echo "Missing chart source: ${SOURCE_TEX}" >&2
  exit 1
fi

mkdir -p "${OUTPUT_DIR}"

WORK_DIR="$(mktemp -d)"
trap 'rm -rf "${WORK_DIR}"' EXIT

ln -s "${SCRIPT_DIR}/landtag_extraction_chart.tex" "${WORK_DIR}/landtag_extraction_chart.tex"
ln -s "${SCRIPT_DIR}/flowchart" "${WORK_DIR}/flowchart"

compile_tex() {
  if command -v latexmk >/dev/null 2>&1; then
    latexmk \
      -pdf \
      -interaction=nonstopmode \
      -halt-on-error \
      -output-directory="${WORK_DIR}" \
      -cd \
      "${WORK_DIR}/landtag_extraction_chart.tex" >/dev/null
    return 0
  fi

  if command -v pdflatex >/dev/null 2>&1; then
    pdflatex \
      -interaction=nonstopmode \
      -halt-on-error \
      -output-directory="${WORK_DIR}" \
      "${WORK_DIR}/landtag_extraction_chart.tex" >/dev/null
    return 0
  fi

  echo "Neither latexmk nor pdflatex is available." >&2
  return 1
}

convert_pdf_to_svg() {
  local pdf_path="$1"
  local svg_path="$2"

  if command -v pdf2svg >/dev/null 2>&1; then
    pdf2svg "${pdf_path}" "${svg_path}"
    return 0
  fi

  if command -v pdftocairo >/dev/null 2>&1; then
    pdftocairo -svg "${pdf_path}" "${svg_path}"
    return 0
  fi

  if command -v inkscape >/dev/null 2>&1; then
    inkscape "${pdf_path}" --export-filename="${svg_path}" >/dev/null 2>&1
    return 0
  fi

  if command -v mutool >/dev/null 2>&1; then
    mutool draw -F svg -o "${svg_path}" "${pdf_path}" >/dev/null 2>&1
    return 0
  fi

  echo "No PDF->SVG converter found. Tried pdf2svg, pdftocairo, inkscape, and mutool." >&2
  return 1
}

crop_pdf_if_possible() {
  local input_pdf="$1"
  local output_pdf="$2"

  if command -v pdfcrop >/dev/null 2>&1; then
    pdfcrop "${input_pdf}" "${output_pdf}" >/dev/null 2>&1
    return 0
  fi

  cp "${input_pdf}" "${output_pdf}"
  echo "Warning: pdfcrop not found; using uncropped PDF." >&2
}

PREPARE_SCRIPT="${SCRIPT_DIR}/prepare_landtag_flowchart_assets.py"
if [[ -f "${PREPARE_SCRIPT}" ]]; then
  python3 "${PREPARE_SCRIPT}"
fi

compile_tex

GENERATED_PDF="${WORK_DIR}/landtag_extraction_chart.pdf"
if [[ ! -f "${GENERATED_PDF}" ]]; then
  echo "LaTeX compilation did not produce ${GENERATED_PDF}." >&2
  exit 1
fi

crop_pdf_if_possible "${GENERATED_PDF}" "${OUTPUT_PDF}"
convert_pdf_to_svg "${OUTPUT_PDF}" "${OUTPUT_SVG}"

OPTIMIZE_SCRIPT="${SCRIPT_DIR}/optimize_landtag_extraction_svg.py"
if [[ -f "${OPTIMIZE_SCRIPT}" ]]; then
  python3 "${OPTIMIZE_SCRIPT}" "${OUTPUT_SVG}"
fi

OUTPUT_HTML="${SCRIPT_DIR}/landtag_extraction_figure.html"
OVERLAY_SCRIPT="${SCRIPT_DIR}/add_landtag_extraction_html_overlay.py"
if [[ -f "${OVERLAY_SCRIPT}" && "${LANDTAG_BUILD_LEGACY_OVERLAY:-0}" == "1" ]]; then
  python3 "${OVERLAY_SCRIPT}" "${OUTPUT_SVG}" "${OUTPUT_HTML}"
else
  echo "Skipping legacy HTML overlay (slide uses pure HTML in _measurement.qmd)." >&2
fi

echo "Wrote:"
echo "  ${OUTPUT_PDF}"
echo "  ${OUTPUT_SVG}"
