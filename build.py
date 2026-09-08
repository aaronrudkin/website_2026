#!/usr/bin/env python3
from __future__ import annotations

import html
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ICONS: dict[str, str] = {
    "email": (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" '
        'aria-hidden="true"><path d="M1.5 8.67v8.58a3 3 0 0 0 3 3h15a3 3 '
        "0 0 0 3-3V8.67l-8.928 5.493a3 3 0 0 1-3.144 0L1.5 8.67zM22.5 "
        "6.908V6.75a3 3 0 0 0-3-3h-15a3 3 0 0 0-3 3v.158l9.714 5.978a1.5 "
        '1.5 0 0 0 1.572 0L22.5 6.908z"/></svg>'
    ),
    "github": (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" '
        'aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 '
        "5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 "
        "0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 "
        "18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 "
        "1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776"
        ".417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 "
        "0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 "
        "1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 "
        ".405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 "
        "3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 "
        "5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 "
        "0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627"
        '-5.373-12-12-12"/></svg>'
    ),
    "scholar": (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" '
        'aria-hidden="true"><path d="M5.242 13.769 0 9.5 12 0l12 9.5-5.242 '
        "4.269C17.548 11.249 14.978 9.5 12 9.5c-2.977 0-5.548 1.748-6.758 "
        '4.269zM12 10a7 7 0 1 0 0 14 7 7 0 0 0 0-14z"/></svg>'
    ),
    "cv": (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" '
        'class="icon-doc" aria-hidden="true">'
        '<path d="M7 2h8.2L20 6.8V20.2c0 .99-.8 1.8-1.8 1.8H7c-.99 '
        '0-1.8-.81-1.8-1.8V3.8C5.2 2.81 6.01 2 7 2z"/>'
        '<path class="fold" d="M15.2 2v4.8H20"/>'
        '<text x="12.6" y="16.5" text-anchor="middle">CV</text>'
        "</svg>"
    ),
}


def parse_yaml(text: str) -> dict | list:
    lines = [
        line.rstrip()
        for line in text.splitlines()
        if line.strip() and not line.lstrip().startswith("#")
    ]
    value, _ = _parse_block(lines, 0, 0)
    if not isinstance(value, (dict, list)):
        raise ValueError("YAML root must be a mapping or list")
    return value


def _indent(line: str) -> int:
    return len(line) - len(line.lstrip(" "))


def _parse_block(lines: list[str], i: int, min_indent: int) -> tuple[object, int]:
    if i >= len(lines):
        return {}, i
    if lines[i].lstrip().startswith("- "):
        return _parse_list(lines, i, min_indent)
    return _parse_map(lines, i, min_indent)


def _parse_map(lines: list[str], i: int, min_indent: int) -> tuple[dict, int]:
    result: dict[str, object] = {}
    while i < len(lines):
        line = lines[i]
        indent = _indent(line)
        if indent < min_indent:
            break
        if line.lstrip().startswith("- "):
            break
        if indent > min_indent and result:
            break
        stripped = line.strip()
        if ":" not in stripped:
            raise ValueError(f"Expected key: value at {stripped!r}")
        key, rest = stripped.split(":", 1)
        key = key.strip()
        rest = rest.strip()
        i += 1
        if rest == "|":
            block, i = _parse_literal(lines, i, indent + 2)
            result[key] = block
            continue
        if rest:
            result[key] = _parse_scalar(rest)
            continue
        if i >= len(lines) or _indent(lines[i]) <= indent:
            result[key] = {}
            continue
        child, i = _parse_block(lines, i, indent + 2)
        result[key] = child
    return result, i


def _parse_list(lines: list[str], i: int, min_indent: int) -> tuple[list, int]:
    result: list[object] = []
    while i < len(lines):
        line = lines[i]
        indent = _indent(line)
        if indent < min_indent:
            break
        stripped = line.strip()
        if not stripped.startswith("- "):
            break
        item = stripped[2:]
        i += 1
        if item and ":" not in item:
            result.append(_parse_scalar(item))
            continue
        item_map: dict[str, object] = {}
        if item:
            if ":" not in item:
                raise ValueError(f"Expected key: value at {item!r}")
            k, rest = item.split(":", 1)
            item_map[k.strip()] = _parse_scalar(rest.strip()) if rest.strip() else {}
        child_indent = indent + 2
        while i < len(lines) and _indent(lines[i]) >= child_indent and not lines[i].lstrip().startswith("- "):
            nested, i = _parse_map(lines, i, child_indent)
            item_map.update(nested)
            break
        result.append(item_map)
    return result, i


def _parse_literal(lines: list[str], i: int, min_indent: int) -> tuple[str, int]:
    chunk: list[str] = []
    while i < len(lines) and _indent(lines[i]) >= min_indent:
        chunk.append(lines[i][min_indent:])
        i += 1
    return "\n".join(chunk), i


def _parse_scalar(value: str) -> str | bool | None:
    if value in ("", "~", "null"):
        return None
    if value in ("true", "false"):
        return value == "true"
    if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
        return value[1:-1]
    return value


def root_prefix(out_path: Path) -> str:
    depth = len(out_path.parent.relative_to(ROOT).parts)
    return "../" * depth


def rewrite_url(url: str, root: str) -> str:
    if not url or url.startswith(("#", "/", "mailto:", "http://", "https://")):
        return url
    return f"{root}{url}"


def _inline_markdown(text: str, root: str = "") -> str:
    # Unescape first so named entities in markdown (e.g. &ldquo;) survive
    # html.escape instead of becoming &amp;ldquo;.
    escaped = html.escape(html.unescape(re.sub(r"\s+", " ", text.strip())))

    def _image(match: re.Match[str]) -> str:
        src = rewrite_url(match.group(2), root)
        return f'<img src="{src}" alt="{match.group(1)}" loading="lazy">'

    def _link(match: re.Match[str]) -> str:
        href = rewrite_url(match.group(2), root)
        return f'<a href="{href}">{match.group(1)}</a>'

    escaped = re.sub(r"!\[([^\]]*)\]\(([^)]+)\)", _image, escaped)
    escaped = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", _link, escaped)
    escaped = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", escaped)
    escaped = re.sub(r"\*(.+?)\*", r"<em>\1</em>", escaped)
    return escaped


def _is_blockquote(block: str) -> bool:
    lines = [line for line in block.splitlines() if line.strip()]
    return bool(lines) and all(line.lstrip().startswith(">") for line in lines)


def _is_list(block: str) -> bool:
    lines = [line for line in block.splitlines() if line.strip()]
    return bool(lines) and all(line.lstrip().startswith(("- ", "* ")) for line in lines)


def _blockquote_text(block: str) -> str:
    parts: list[str] = []
    for line in block.splitlines():
        stripped = line.strip()
        if stripped == ">":
            parts.append("")
            continue
        if stripped.startswith("> "):
            parts.append(stripped[2:])
            continue
        if stripped.startswith(">"):
            parts.append(stripped[1:].lstrip())
            continue
    return " ".join(part for part in parts if part).strip()


def _list_html(block: str, root: str = "") -> str:
    items: list[str] = []
    for line in block.splitlines():
        stripped = line.strip()
        if stripped.startswith("- "):
            items.append(stripped[2:])
        elif stripped.startswith("* "):
            items.append(stripped[2:])
    rendered = "".join(f"<li>{_inline_markdown(item, root)}</li>" for item in items)
    return f'<ul class="work-notes">{rendered}</ul>'


def _is_sidenote(block: str) -> bool:
    lines = [line for line in block.splitlines() if line.strip()]
    return bool(lines) and all(line.lstrip().startswith("^") for line in lines)


def _sidenote_text(block: str) -> str:
    parts: list[str] = []
    for line in block.splitlines():
        stripped = line.strip()
        if stripped == "^":
            continue
        if stripped.startswith("^ "):
            parts.append(stripped[2:])
            continue
        if stripped.startswith("^"):
            parts.append(stripped[1:].lstrip())
    return " ".join(parts).strip()


def _sidenote_html(blocks: list[str], root: str = "") -> str:
    chunks: list[str] = []
    for block in blocks:
        text = _sidenote_text(block)
        if text:
            chunks.append(f"<p>{_inline_markdown(text, root)}</p>")
    return f'<aside class="sidenote">{"".join(chunks)}</aside>'


def _is_extra(block: str) -> bool:
    return _is_blockquote(block) or _is_list(block) or _is_sidenote(block)


def _is_small_open(block: str) -> bool:
    return bool(re.match(r"^<small>\s*", block, flags=re.I))


def _is_small_close(block: str) -> bool:
    return bool(re.search(r"</small>\s*$", block, flags=re.I))


def _strip_small_tags(block: str) -> str:
    text = re.sub(r"^<small>\s*", "", block, count=1, flags=re.I)
    text = re.sub(r"\s*</small>\s*$", "", text, flags=re.I)
    return text.strip()


_YOUTUBE_RE = re.compile(
    r"^(?:https?://)?(?:www\.)?(?:youtube\.com/watch\?v=|youtu\.be/)([\w-]{11})/?$"
)


def _youtube_id(block: str) -> str | None:
    match = _YOUTUBE_RE.fullmatch(block.strip())
    return match.group(1) if match else None


def _youtube_html(video_id: str) -> str:
    src = html.escape(
        f"https://www.youtube-nocookie.com/embed/{video_id}?cc_load_policy=0",
        quote=True,
    )
    return (
        '<div class="video">'
        f'<iframe src="{src}" title="YouTube video" width="560" height="315" '
        'allow="accelerometer; autoplay; clipboard-write; encrypted-media; '
        'gyroscope; picture-in-picture; web-share" '
        'referrerpolicy="strict-origin-when-cross-origin" '
        "allowfullscreen loading=\"lazy\"></iframe>"
        "</div>"
    )


def markdown_to_html(text: str, root: str = "") -> str:
    blocks = [part.strip() for part in re.split(r"\n\s*\n", text.strip()) if part.strip()]
    html_parts: list[str] = []
    i = 0
    in_small = False
    while i < len(blocks):
        raw = blocks[i]
        if raw == "---":
            html_parts.append('<hr class="section-rule">')
            i += 1
            continue
        if raw.startswith("### "):
            heading = _inline_markdown(raw[4:].strip(), root)
            html_parts.append(f"<h3>{heading}</h3>")
            i += 1
            continue
        if raw.startswith("## "):
            heading = _inline_markdown(raw[3:].strip(), root)
            html_parts.append(f"<h2>{heading}</h2>")
            i += 1
            continue
        if yt_id := _youtube_id(raw):
            html_parts.append(_youtube_html(yt_id))
            i += 1
            continue
        if re.fullmatch(r"<small>", raw, flags=re.I):
            in_small = True
            i += 1
            continue
        if re.fullmatch(r"</small>", raw, flags=re.I):
            in_small = False
            i += 1
            continue

        if _is_blockquote(raw):
            text = _blockquote_text(raw)
            html_parts.append(
                f'<div class="abstract"><p>{_inline_markdown(text, root)}</p></div>'
            )
            i += 1
            continue
        if _is_list(raw):
            html_parts.append(_list_html(raw, root))
            i += 1
            continue
        if _is_sidenote(raw):
            html_parts.append(_sidenote_html([raw], root))
            i += 1
            continue

        if _is_small_open(raw):
            in_small = True
        closed = _is_small_close(raw)
        text_body = _strip_small_tags(raw)

        extras: list[str] = []
        j = i + 1
        while j < len(blocks) and _is_extra(blocks[j]):
            extras.append(blocks[j])
            j += 1
        if extras:
            parts = [f'<p class="work-title">{_inline_markdown(text_body, root)}</p>']
            abstracts: list[str] = []
            notes: list[str] = []
            sidenotes: list[str] = []
            for extra in extras:
                if _is_sidenote(extra):
                    sidenotes.append(extra)
                elif _is_blockquote(extra):
                    abstracts.append(_blockquote_text(extra))
                else:
                    notes.append(extra)
            if abstracts:
                body = "</p><p>".join(
                    _inline_markdown(abs_, root) for abs_ in abstracts if abs_
                )
                abstract_html = f'<div class="abstract"><p>{body}</p></div>'
                if sidenotes:
                    parts.append(
                        '<div class="abstract-block">\n        '
                        + _sidenote_html(sidenotes, root)
                        + "\n        "
                        + abstract_html
                        + "\n      </div>"
                    )
                else:
                    parts.append(abstract_html)
            elif sidenotes:
                parts.append(_sidenote_html(sidenotes, root))
            if notes:
                parts.append(_list_html("\n".join(notes), root))
            inner = "\n        ".join(parts)
            body_html = f'<div class="work-body">\n        {inner}\n      </div>'
            html_parts.append(
                '<article class="work">\n      '
                + body_html
                + "\n      </article>"
            )
            i = j
            if closed:
                in_small = False
            continue

        css_class = ' class="small"' if in_small else ""
        html_parts.append(f"<p{css_class}>{_inline_markdown(text_body, root)}</p>")
        if closed:
            in_small = False
        i += 1
    return "\n      ".join(html_parts)


def render_links(links: list[dict], root: str = "") -> str:
    items: list[str] = []
    for link in links:
        label = html.escape(str(link["label"]))
        url = html.escape(rewrite_url(str(link["url"]), root), quote=True)
        icon_name = str(link["icon"])
        if icon_name not in ICONS:
            raise KeyError(f"Unknown icon {icon_name!r}")
        items.append(
            "        "
            f'<li><a href="{url}" title="{label}">'
            f"{ICONS[icon_name]}"
            f'<span class="visually-hidden">{label}</span>'
            "</a></li>"
        )
    return "\n".join(items)


def split_frontmatter(text: str) -> tuple[dict, str]:
    """Optional YAML frontmatter between leading --- fences; else empty meta."""
    if not text.startswith("---"):
        return {}, text
    end = text.find("\n---", 3)
    if end == -1:
        return {}, text
    raw = text[3:end].strip()
    body = text[end + 4 :]
    if body.startswith("\n"):
        body = body[1:]
    if not raw:
        return {}, body
    meta = parse_yaml(raw)
    if not isinstance(meta, dict):
        raise ValueError("Markdown frontmatter must be a mapping")
    return meta, body


def render(
    site: dict,
    body: str,
    template: str,
    root: str = "",
    title: str | None = None,
) -> str:
    page_title = title if title is not None else str(site["name"])
    replacements = {
        "root": root,
        "title": html.escape(page_title),
        "name": html.escape(str(site["name"])),
        "headshot": html.escape(rewrite_url(str(site["headshot"]), root), quote=True),
        "headshot_alt": html.escape(str(site["headshot_alt"]), quote=True),
        "banner_src": html.escape(rewrite_url(str(site["banner"]), root), quote=True),
        "links": render_links(site["links"], root),
        "body": body,
    }
    out = template
    for key, value in replacements.items():
        out = out.replace("{{" + key + "}}", value)
    return out


def discover_pages() -> list[tuple[Path, Path]]:
    pages: list[tuple[Path, Path]] = []
    for md in sorted((ROOT / "inputs").rglob("*.md")):
        rel = md.relative_to(ROOT / "inputs")
        pages.append((md, ROOT / rel.with_suffix(".html")))
    return pages


def main() -> None:
    site = parse_yaml((ROOT / "inputs/content.yml").read_text(encoding="utf-8"))
    if not isinstance(site, dict):
        raise ValueError("content.yml must be a mapping")
    template = (ROOT / "inputs/template.html").read_text(encoding="utf-8")
    pages = discover_pages()
    if not pages:
        raise SystemExit("No markdown pages found under inputs/")
    for src, dest in pages:
        root = root_prefix(dest)
        meta, md = split_frontmatter(src.read_text(encoding="utf-8"))
        body = markdown_to_html(md, root)
        title = str(meta["title"]) if meta.get("title") is not None else None
        html_out = render(site, body, template, root, title=title)
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(html_out, encoding="utf-8")
        print(f"Wrote {dest.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
