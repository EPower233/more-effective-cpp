"""Verify static VitePress HTML, local references, fragments and figure assets.

Unresolved fragments and deferred content need separate runtime checks. This
offline verifier never runs page scripts, fetches URLs or infers dynamic IDs.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
import os
import re
import stat
import sys
from collections import Counter
from functools import lru_cache
from html.parser import HTMLParser
from pathlib import Path, PurePosixPath
from urllib.parse import quote, unquote, urljoin, urlsplit
from xml.etree import ElementTree

RASTER_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".tif", ".tiff", ".avif"}
RASTER_DATA = re.compile(r"data:image/(?:png|jpe?g|webp|gif|bmp|tiff?|avif)(?:[;,])", re.I)
VECTOR_CONTENT = {"circle", "ellipse", "line", "path", "polygon", "polyline", "rect", "text", "use"}
VECTOR_DEFINITIONS = {"defs", "clipPath", "mask", "pattern", "symbol", "marker"}
CONTENT_KINDS = {
    "diagram": {"svg", "inline-svg"},
    "text": {"native-text"}, "math": {"native-math"}, "table": {"native-table"}, "code": {"native-code"},
    "photo": {"raster"}, "original": {"raster", "svg", "inline-svg"}, "cover": {"raster", "svg", "inline-svg"},
    "map": {"raster", "svg", "inline-svg"}, "measurement": {"raster", "svg", "inline-svg"},
}
HEADING = re.compile(r"h([1-6])$")
DRIVE = re.compile(r"^[A-Za-z]:")
EMPTY_APP = re.compile(r"""<div\s+id=["']app["']\s*>\s*</div>""", re.I)


def dist_candidates(route: str) -> tuple[str, ...]:
    rel = route.lstrip("/")
    if not rel or rel.endswith("/"):
        return (rel + "index.html",)
    # A directory can be served via an ordinary trailing-slash redirect.
    return (rel, rel + "/index.html") + (() if rel.lower().endswith(".html") else (rel + ".html",))


def decoded_path(path: str) -> str:
    path = unquote(path, errors="strict")
    if ("\\" in path or "\x00" in path or "//" in path or
            any(p in {".", ".."} or DRIVE.match(p) for p in path.split("/"))):
        raise ValueError("Unsafe or non-canonical URL path.")
    return path


def local_target(base: str, name: str, url: str, document_base: str = "") -> tuple[str, str] | None:
    """Return a dist key and decoded fragment. None means a non-local URL."""
    if any(DRIVE.match(v) or v.lower().startswith("file:") for v in (url, document_base)):
        raise ValueError("Filesystem paths cannot be used as site links.")
    # Quote the *actual* filename before resolving. A literal '%' in its name
    # must survive a same-page #link. Never pass a URL to a filesystem API.
    context = quote(base + name)
    if document_base:
        context = urljoin(context, document_base)
    resolved = urlsplit(urljoin(context, url))
    if resolved.scheme or resolved.netloc:
        return None
    path = decoded_path(resolved.path)
    if path == base.rstrip("/"):
        path = base
    if not path.startswith(base):
        raise OutsideBase
    return path[len(base):], unquote(resolved.fragment.split(":~:", 1)[0], errors="strict")


class OutsideBase(ValueError):
    def __init__(self):
        super().__init__("Reference outside the deployment base.")


def srcset_urls(value: str):
    # A comma in a data URL is part of the URL, not a candidate separator.
    while value:
        value = value.lstrip(" \t\n\r\f,")
        if not value:
            return
        fields = value.split(None, 1)
        yield fields[0].rstrip(",")
        value = fields[1] if len(fields) == 2 else ""
        if not fields[0].endswith(","):
            value = value.partition(",")[2]


class Page(HTMLParser):
    def __init__(self, file: Path) -> None:
        super().__init__()
        self.ids: Counter[str] = Counter()
        self.named_anchors: Counter[str] = Counter()
        self.urls: list[tuple[str, str]] = []
        self.svg_images: list[str] = []
        self.document_base = ""
        self.template_depth = 0
        raw = file.read_bytes()
        self.sha256 = hashlib.sha256(raw).hexdigest()
        source = raw.decode("utf-8-sig")
        self.empty = not source.strip()
        # VitePress also emits a client-only 404 shell by design.
        self.deferred = file.name != "404.html" and bool(EMPTY_APP.search(source))
        self.feed(source)
        self.close()

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = dict(attrs)
        if tag == "template":
            self.template_depth += 1
        if self.template_depth:
            return
        if tag == "base":
            if not self.document_base:
                self.document_base = (attr_map.get("href") or "").strip()
            return
        if "data-book-part" in attr_map or "book-pending" in (attr_map.get("class") or "").split():
            self.deferred = True
        if identifier := attr_map.get("id"):
            self.ids[identifier] += 1
        if tag == "a" and (anchor := attr_map.get("name")):
            self.named_anchors[anchor] += 1
        if tag == "image":
            self.svg_images.append(attr_map.get("href") or attr_map.get("xlink:href") or "<image>")
        rel = (attr_map.get("rel") or "").lower().split()
        document = tag == "link" and any(r in {"canonical", "alternate", "prev", "next"} for r in rel)
        for key in ("href", "src", "xlink:href", "poster"):
            val = (attr_map.get(key) or "").strip()
            if val:
                kind = "document" if document else tag
                self.urls.append(("img" if key == "poster" else kind, val))
        if tag in {"img", "source"}:
            candidates = list(srcset_urls(attr_map.get("srcset") or ""))
            self.urls.extend(("img", url) for url in candidates)
            if tag == "img" and not candidates and not (attr_map.get("src") or "").strip():
                self.urls.append(("img", ""))

    def handle_endtag(self, tag: str) -> None:
        if tag == "template" and self.template_depth:
            self.template_depth -= 1


def unique_fields(items):
    # json.loads normally keeps only the last occurrence of a repeated ID or route.
    result = {}
    for key, value in items:
        if key in result:
            raise ValueError(f"Duplicate JSON key {key!r}.")
        result[key] = value
    return result


def required_text(record: dict, key: str) -> str:
    if not isinstance(record, dict):
        raise ValueError("Expected a JSON object.")
    value = record.get(key)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"Missing or empty {key!r}.")
    return value


def records_by_id(rows: list[dict]) -> dict[str, dict]:
    if not isinstance(rows, list):
        raise ValueError("Source figures and dispositions must be lists.")
    records = {}
    for row in rows:
        key = required_text(row, "id")
        if key in records:
            raise ValueError(f"Duplicate figure ID {key!r}.")
        records[key] = row
    return records


def local_asset(record: dict) -> str:
    asset = required_text(record, "asset")
    path = PurePosixPath(asset)
    if path.is_absolute() or path.as_posix() != asset or ".." in path.parts or any(c in asset for c in "\\:#?"):
        raise ValueError(f"Use a dist-relative asset path, received {asset!r}.")
    return asset


def project_page(route: str, pages: dict[str, Page]) -> str | None:
    # Manifests contain logical project routes, independent of hosting rewrites.
    if not isinstance(route, str) or not route.startswith("/") or any(c in route for c in "\\:#?"):
        raise ValueError("Use a project-relative route beginning with / without the deployment base.")
    return next((name for name in dist_candidates(decoded_path(route)) if name in pages), None)


def has_vector_content(svg) -> bool:
    # Definition-only drawings require a visible <use> or other drawable node.
    for node in svg:
        if not isinstance(node.tag, str):
            continue
        tag = node.tag.rsplit("}", 1)[-1]
        if tag in VECTOR_DEFINITIONS:
            continue
        if tag in VECTOR_CONTENT or has_vector_content(node):
            return True
    return False


@lru_cache(maxsize=32)
def _article_id_map(article) -> dict[str, list]:
    mapping: dict[str, list] = {}
    for el in article.iter():
        eid = el.get("id")
        if eid:
            mapping.setdefault(eid, []).append(el)
    return mapping


def figure_nodes(article, fragment: str):
    targets = _article_id_map(article).get(fragment, [])
    if len(targets) != 1:
        raise ValueError("Expected one target ID in the rendered article.")
    target = targets[0]
    heading = HEADING.fullmatch(target.tag)
    yield from target.iter()
    if heading:
        for sibling in target.itersiblings():
            sibling_heading = HEADING.fullmatch(sibling.tag) if isinstance(sibling.tag, str) else None
            if sibling_heading and sibling_heading[1] <= heading[1]:
                break
            yield from sibling.iter()


def article_for(page: Path):
    from lxml import html
    try:
        doc = html.document_fromstring(page.read_bytes(), parser=html.HTMLParser(encoding="utf-8", no_network=True))
    except html.etree.ParserError as exc:
        raise ValueError(f"Cannot inspect HTML in {page.name}: {exc}") from exc
    for inert in doc.xpath("//template | //noscript"):
        inert.drop_tree()
    articles = doc.xpath('//*[contains(concat(" ", normalize-space(@class), " "), " vp-doc ")]')
    if len(articles) == 1:
        return articles[0]
    # Avoid silently retaining only the first column in an already paired page.
    mains = doc.xpath("//main")
    return mains[0] if not articles and len(mains) == 1 else doc.body


def picture_sources(node):
    # Alternatives are real candidates even when the desktop viewport never selects them.
    # Coalesce duplicate URLs only within the same element.
    if node.tag == "svg":
        yield "inline", ""
    seen = set()
    for attr in ("src", "srcset", "data-src", "data-srcset"):
        value = (node.get(attr) or "").strip()
        for url in srcset_urls(value) if attr.endswith("srcset") else (value,):
            if url and url not in seen:
                seen.add(url)
                yield attr, url


def figure_inventory(files, pages, base):
    """Collect independent evidence from static article markup, before looking at the ledger."""
    from lxml import html

    @lru_cache(maxsize=None)
    def snapshot(asset):
        path = files.get(asset)
        if path is None:
            return "missing", None
        data = path.read_bytes()
        ext = path.suffix.lower()
        # A format signature is a preflight, not a decode. The source gate also uses Pillow.
        magic = {".png": b"\x89PNG\r\n\x1a\n", ".jpg": b"\xff\xd8\xff", ".jpeg": b"\xff\xd8\xff",
                 ".bmp": b"BM", ".gif": (b"GIF87a", b"GIF89a"), ".tiff": (b"II*\0", b"MM\0*")}
        magic[".tif"] = magic[".tiff"]
        raster = ((ext in magic and data.startswith(magic[ext])) or
                  (ext == ".webp" and data.startswith(b"RIFF") and data[8:12] == b"WEBP") or
                  (ext == ".avif" and data[4:8] == b"ftyp" and b"avi" in data[8:40]))
        kind = "svg" if ext == ".svg" else "raster" if raster else "unknown"
        return kind, hashlib.sha256(data).hexdigest()

    uses = []
    for page in sorted(pages):
        if pages[page].empty:
            continue
        article = article_for(files[page])
        if article is None:
            continue
        for node in article.xpath(".//img | .//picture/source | .//svg[not(ancestor::svg)]"):
            parents = [node, *node.iterancestors()]
            if node.tag == "svg" and any(p.tag in {"math", "mjx-container"} or
                                         "katex" in (p.get("class") or "").split() for p in parents):
                continue
            owner = node.getparent().find("img") if node.tag == "source" else node
            caption = next((p.find("figcaption") for p in parents if p.tag == "figure"), None)
            label = ((owner.get("alt") or owner.get("aria-label") or "").strip() if owner is not None else "")
            if not label and caption is not None:
                label = caption.text_content().strip()
            if not label and node.tag == "svg":
                label = (node.findtext("title") or "").strip()
            for attr, url in picture_sources(node):
                use = dict(page=page, line=node.sourceline, targets=[p.get("id") for p in parents if p.get("id")],
                           attr=attr, label=label, kind="unresolved", asset=None, view="", ids=[])
                if attr == "inline":
                    raw = html.tostring(node, encoding="unicode", with_tail=False)
                    use.update(kind="inline-svg", inline=raw, sha256=hashlib.sha256(raw.encode()).hexdigest())
                else:
                    try:
                        target = local_target(base, page, url, pages[page].document_base)
                    except ValueError:
                        target = None
                    if target:
                        kind, digest = snapshot(target[0])
                        use.update(kind=kind, asset=target[0], view=target[1], sha256=digest)
                uses.append(use)
    return dict(version=1, pages=len(pages), documents={p: page.sha256 for p, page in pages.items()},
                deferred=[p for p in pages if pages[p].deferred],
                uses=uses, language_pairs=[])


def strict_vector(svg, *, inline=False):
    """Standalone deploy script, so this small gate must also work outside the skill."""
    box = (svg.get("viewbox" if inline else "viewBox") or "").replace(",", " ").split()
    if len(box) != 4 or not all(math.isfinite(float(v)) for v in box) or min(map(float, box[2:])) <= 0:
        raise ValueError("Missing or invalid SVG viewBox.")
    ids, references = set(), set()
    for node in svg.iter():
        if not isinstance(node.tag, str):
            continue
        if node.tag.rsplit("}", 1)[-1].lower() in {"image", "feimage", "img", "foreignobject", "script"}:
            raise ValueError("Non-vector or active SVG element.")
        if identifier := node.get("id"):
            if identifier in ids:
                raise ValueError(f"Duplicate SVG ID {identifier!r}.")
            ids.add(identifier)
        for key, value in node.attrib.items():
            local = key.rsplit("}", 1)[-1].lower()
            if local.startswith("on") or (local in {"href", "xlink:href", "src"} and not value.strip().startswith("#")):
                raise ValueError("Active or external SVG reference.")
            if local in {"href", "xlink:href", "src"}:
                references.add(unquote(value.strip()[1:]))
        css = " ".join(node.attrib.values())
        if node.tag.endswith("style"):
            css += " " + (node.text or "")
        if re.search(r"@import\b|data:image|url\(\s*['\"]?(?!#)[^'\"\s]", css, re.I):
            raise ValueError("External or embedded SVG dependency.")
        references.update(unquote(target) for target in re.findall(r"""url\(\s*['"]?#([^\s)'"]+)""", css, re.I))
    if references - ids:
        raise ValueError(f"Missing SVG reference #{sorted(references - ids)[0]}.")


def check_picture(use, key, kind):
    if use["kind"] != kind:
        raise ValueError("Unexpected image format or missing file. Check the file signature.")
    if not use["label"]:
        raise ValueError("Supply meaningful alt text, aria-label, title or a figure caption.")
    use["ids"].append(key)


def close_inventory(inventory, manifest, issues):
    by_id = {}
    for use in inventory["uses"]:
        if len(use["ids"]) != 1:
            issue = "unclassified" if not use["ids"] else "multiply-classified"
            place = next(iter(use["targets"]), "line " + str(use["line"]))
            issues[(issue + "-figure-use", use["page"], f"{place}: {use['asset'] or use['kind']}")] += 1
        else:
            by_id[use["ids"][0]] = use

    pairs = manifest.get("language_pairs", [])
    if not isinstance(pairs, list):
        raise ValueError("language_pairs must be a list.")
    seen = set()
    for pair in pairs:
        left, right, mode = (required_text(pair, field) for field in ("left", "right", "mode"))
        sides = frozenset((left, right))
        if len(sides) != 2 or sides in seen or mode not in {"switch", "shared"}:
            raise ValueError("Use two distinct IDs once per pair, with mode switch or shared.")
        seen.add(sides)
        if not all(k in by_id and by_id[k]["kind"] in {"svg", "inline-svg"} for k in sides):
            issues[("invalid-figure-pair", left, right)] += 1
            continue
        a, b = by_id[left], by_id[right]
        if mode == "switch" and (a["sha256"], a["view"]) == (b["sha256"], b["view"]):
            issues[("identical-switch-assets", left, right)] += 1
        inventory["language_pairs"].append(dict(left=left, right=right, mode=mode))


def verify_figure_manifest(manifest_path, files, base, pages, rasters, svg_with_bitmap, issues,
                           inventory=None) -> set[str]:
    """Validate declared source coverage and the actual representation near each target."""
    try:
        from lxml import html
    except ImportError as error:
        raise ValueError("Install lxml to verify a figure manifest.") from error

    manifest = json.loads(manifest_path.read_text(encoding="utf-8-sig"), object_pairs_hook=unique_fields)
    policy = manifest.get("policy")
    if type(manifest.get("version")) is not int or manifest["version"] not in (1, 2) or policy not in {"svg-only", "explicit-raster"}:
        raise ValueError("Expected a version 1 or 2 figure manifest with policy svg-only or explicit-raster.")
    strict = manifest["version"] == 2
    if not strict and "language_pairs" in manifest:
        raise ValueError("language_pairs requires version 2.")
    by_page = {}
    if strict:
        if inventory is None:
            inventory = figure_inventory(files, pages, base)
        for use in inventory["uses"]:
            by_page.setdefault(use["page"], []).append(use)
    required_text(manifest, "source_inventory_evidence")
    source = records_by_id(manifest["source_figures"])
    dispositions = records_by_id(manifest["dispositions"])
    if not source or not dispositions:
        raise ValueError("Figure manifest source_figures and dispositions must not be empty (0/0 bypass disallowed).")
    allowed_rasters = set()
    raster_paths = set(rasters)
    bitmap_svgs = set(svg_with_bitmap)

    @lru_cache(maxsize=16)
    def primary_article(page):
        if strict:
            article = article_for(files[page])
            if article is None:
                raise ValueError("Missing article body.")
            return article
        doc = html.fromstring(files[page].read_bytes(), parser=html.HTMLParser(encoding="utf-8", no_network=True))
        for inert in doc.xpath("//template"):
            inert.drop_tree()
        articles = doc.xpath('//*[contains(concat(" ", normalize-space(@class), " "), " vp-doc ")]')
        if not articles:
            raise ValueError("Missing .vp-doc article.")
        return articles[0]

    for item in manifest.get("approved_site_images", []):
        asset = local_asset(item)
        required_text(item, "reason")
        if policy != "explicit-raster" or asset not in raster_paths:
            issues[("invalid-approved-raster", "-", asset)] += 1
        else:
            allowed_rasters.add(asset)

    for key in sorted(source.keys() - dispositions.keys()):
        issues[("missing-figure-disposition", "-", key)] += 1
    for key in sorted(dispositions.keys() - source.keys()):
        issues[("unknown-figure-id", "-", key)] += 1
    valid = 0
    for key in sorted(source.keys() & dispositions.keys()):
        src = source[key]
        row = dispositions[key]
        route = row.get("route", "-")
        try:
            required_text(src, "document")
            required_text(src, "label")
            if type(src.get("page")) is not int or src["page"] < 1:
                raise ValueError("Source figure needs a one-based physical PDF page.")
            required_text(row, "evidence")
            route = required_text(row, "route")
            page = project_page(route, pages)
            if page is None:
                raise ValueError("Route does not exist in the build.")
            fragment = required_text(row, "fragment")
            if fragment not in pages[page].ids:
                fragment = unquote(fragment, errors="strict")
            if pages[page].deferred and fragment not in pages[page].ids:
                issues[("runtime-figure-unverified", route, key)] += 1
                continue
            nodes = list(figure_nodes(primary_article(page), fragment))
            kind = row.get("kind")
            if strict:
                nodes = list(nodes[0].iter())  # Require the actual target, never an adjacent heading's whole section.
                content = required_text(src, "content")
                if kind not in CONTENT_KINDS.get(content, set()):
                    raise ValueError(f"Content {content!r} cannot be classified as {kind!r}.")
                if kind in {"svg", "raster", "inline-svg"}:
                    expected = None if kind == "inline-svg" else local_asset(row)
                    uses = [u for u in by_page.get(page, []) if fragment in u["targets"]
                            and u["asset"] == expected and u["view"] == row.get("view", "")]
                    if len(uses) != 1:
                        raise ValueError("Need one matching image at this exact ID. Check view, variants and repeated uses.")
                    use = uses[0]
            if kind == "native-table":
                if not any(node.tag == "table" and node.xpath(".//tr[th or td]") for node in nodes):
                    raise ValueError("Missing native table with cells at the target.")
            elif kind == "native-math":
                # Match rendered math rather than arbitrary inline SVG or a formula in image alt text.
                def rendered_math(node):
                    if not isinstance(node.tag, str):
                        return False
                    classes = (node.get("class") or "").split()
                    if ("katex" not in classes and node.tag != "math" and
                            not (node.tag == "mjx-container" and node.get("jax", "").upper() == "CHTML")):
                        return False
                    if node.xpath('.//*[contains(concat(" ", normalize-space(@class), " "), " katex-error ") or self::merror or self::mjx-merror or @data-mjx-error]'):
                        return False
                    return bool(node.text_content().strip() or node.xpath(".//mjx-c"))
                if not any(rendered_math(node) for node in nodes):
                    raise ValueError("Missing rendered native math at the target.")
            elif kind == "native-text":
                sample = " ".join(required_text(row, "sample").split())
                # Match character data, excluding source markup, hidden labels and SVG text.
                allowed = ("not(ancestor::*[self::svg or self::script or self::style or self::template "
                           "or self::noscript or self::math or @hidden or @aria-hidden='true'])")
                def contains_sample(node):
                    if not isinstance(node.tag, str):
                        return False
                    pieces = node.xpath(".//text()[" + allowed + "]")
                    return any(sample in " ".join(sep.join(pieces).split()) for sep in ("", " "))
                if not any(contains_sample(node) for node in nodes):
                    raise ValueError("Text sample is missing at the target.")
            elif kind == "native-code":
                if not any(node.tag == "code" and node.getparent().tag == "pre" and node.text_content().strip()
                           for node in nodes):
                    raise ValueError("Missing nonempty fenced code at the target.")
            elif kind in {"svg", "raster"}:
                asset = local_asset(row)
                sources = {
                    target[0]
                    for node in nodes if node.tag == "img" and node.get("src")
                    and (target := local_target(base, page, node.get("src").strip(), pages[page].document_base)) is not None
                }
                if (not strict and asset not in sources) or asset not in files:
                    raise ValueError(f"Declared asset {asset!r} is missing or not displayed at the target.")
                if kind == "svg":
                    if PurePosixPath(asset).suffix.lower() != ".svg" or asset in bitmap_svgs:
                        raise ValueError("Expected a bitmap-free SVG asset.")
                    svg = ElementTree.parse(files[asset]).getroot()
                    if svg.tag.rsplit("}", 1)[-1] != "svg" or not has_vector_content(svg):
                        raise ValueError("SVG file has no drawing structure.")
                    if strict:
                        strict_vector(svg)
                    if "view" in row:
                        view = required_text(row, "view")
                        if len([el for el in svg.iter() if el.get("id") == view and el.tag.rsplit("}", 1)[-1] == "view"]) != 1:
                            raise ValueError("Missing or ambiguous named SVG view.")
                        if not strict and not any(node.tag == "img" and node.get("src")
                                   and unquote(urlsplit(node.get("src")).fragment) == view
                                   and (target := local_target(base, page, node.get("src").strip(), pages[page].document_base))
                                   and target[0] == asset for node in nodes):
                            raise ValueError("Wrong SVG view displayed at the target.")
                else:
                    reason = required_text(row, "reason")
                    if strict and reason.strip().lower() in {"keep", "required", "保留", "必须", "需保留", "必需"}:
                        raise ValueError("Explain which original information would be lost by redrawing.")
                    if policy != "explicit-raster" or asset not in raster_paths:
                        raise ValueError("Raster requires explicit-raster policy and this exact built image path.")
                    allowed_rasters.add(asset)
            elif kind == "inline-svg":
                if strict:
                    drawing = html.fragment_fromstring(use["inline"])
                    if not has_vector_content(drawing):
                        raise ValueError("Inline SVG has no drawing structure.")
                    strict_vector(drawing, inline=True)
                if not any(node.tag == "svg" and not node.xpath(
                    'ancestor::mjx-container | ancestor::math | ancestor::*[contains(concat(" ", normalize-space(@class), " "), " katex ")] | .//image')
                           and has_vector_content(node) for node in nodes):
                    raise ValueError("Missing bitmap-free inline SVG drawing at the target.")
            else:
                raise ValueError("Use native-text, native-math, native-table, native-code, svg, inline-svg or raster.")
            if strict and kind in {"svg", "raster", "inline-svg"}:
                check_picture(use, key, kind)
        except (ValueError, OSError, ElementTree.ParseError, html.etree.ParserError) as error:
            issues[("invalid-figure-disposition", str(route), f"{key}: {error}")] += 1
        else:
            valid += 1
    print(f"Verified figure dispositions: {valid}/{len(source)} (policy: {policy})")
    if strict:
        close_inventory(inventory, manifest, issues)
        print(f"Static article image uses: {len(inventory['uses'])}, language pairs: {len(inventory['language_pairs'])}")
    else:
        print("Version 1 checks declared targets only. Reverse coverage and content class not checked.")
    return allowed_rasters


def verify_references(files, pages, base, args, issues):
    totals = Counter()
    folded = {path.casefold() for path in files}
    for name, page in pages.items():
        if page.empty:
            issues[("empty-html", name, "Empty HTML page")] += 1
        if page.deferred:
            issues[("runtime-content-unverified", name, "deferred content or empty app shell")] += 1
        for identifier, count in page.ids.items():
            if count > 1:
                issues[("duplicate-id", name, identifier)] += count
        if args.figure_manifest:
            for image in page.svg_images:
                issues[("image-in-inline-svg", name, image[:220])] += 1
        for tag, url in page.urls:
            image = tag in {"img", "image"}
            if not url:
                issues[("empty-image-source", name, "<img>")] += 1
                continue
            try:
                target = local_target(base, name, url, page.document_base)
            except OutsideBase:
                issues[("outside-base", name, url)] += 1
                continue
            except ValueError:
                issues[("invalid-url", name, url[:220])] += 1
                continue
            if target is None:
                if image and args.figure_manifest:
                    issues[("non-local-image", name, url[:220])] += 1
                elif image and not args.allow_raster and RASTER_DATA.match(url):
                    issues[("unapproved-raster", name, url[:80])] += 1
                continue
            totals["image" if image else "other"] += 1
            rel, fragment = target
            # Only document links may use directory indexes or clean URLs.
            candidates = dist_candidates(rel) if tag in {"a", "area", "iframe", "document"} else (rel,)
            path = next((p for p in candidates if p in files), None)
            if path is None:
                kind = "path-case-mismatch" if any(p.casefold() in folded for p in candidates) else "missing-file"
                issues[(kind, name, url)] += 1
                continue
            if path == rel + ".html" and not args.clean_urls:
                issues[("extensionless-html-link", name, url)] += 1
            if image and path in pages:
                issues[("html-as-image", name, url)] += 1
            if path in pages and fragment:
                dest = pages[path]
                # HTML first looks up IDs, then legacy named anchors. The user
                # agent also recognizes #top without an explicit target.
                matches = dest.ids[fragment] or dest.named_anchors[fragment]
                if not matches and fragment.lower() != "top":
                    kind = "runtime-fragment-unverified" if dest.deferred else "unresolved-static-fragment"
                    issues[(kind, name, url)] += 1
                elif matches > 1:
                    issues[("ambiguous-fragment", name, url)] += 1
    if not totals and not issues:
        issues[("no-local-references", "-", "No local references checked.")] += 1
    return totals


def paired_routes(path: Path, pages: dict[str, Page], issues: Counter) -> set[str]:
    """Check both route directions and explicit ID pairs, never infer by heading order."""
    bmap = json.loads(path.read_text(encoding="utf-8-sig"), object_pairs_hook=unique_fields)
    maps = {}
    for key in ("zhToEn", "enToZh", "zh_to_en", "en_to_zh"):
        if key in bmap:
            maps[key] = [(b, a) if key.startswith("en") else (a, b)
                         for a, b in bmap[key].items()]
    if "pairs" in bmap:
        maps["pairs"] = [(required_text(p, "zh_route"), required_text(p, "en_route"))
                         for p in bmap["pairs"]]
    entries = next(iter(maps.values()), [])
    routes = set()
    for key, pairs in maps.items():
        for zh, en in pairs:
            if not all(isinstance(r, str) and r.strip() for r in (zh, en)):
                raise ValueError("Expected nonempty route strings.")
            routes.update((zh, en))
        if Counter(pairs) != Counter(entries):
            issues[("conflicting-bilingual-map", "-", key)] += 1
    by_zh = {}
    by_en = {}
    for zh, en in entries:
        if zh in by_zh or en in by_en or zh == en:
            issues[("ambiguous-bilingual-pair", zh, en)] += 1
        by_zh[zh], by_en[en] = en, zh
    for route, aliases in bmap.get("fragments", {}).items():
        zh = route if route in by_zh else route.rstrip("/") + "/"
        if zh not in by_zh:
            issues[("unpaired-fragment-route", route, "-")] += 1
            continue
        targets = set()
        for left, right in aliases.items():
            if not all(isinstance(f, str) and f.strip() and not f.startswith("#") for f in (left, right)):
                raise ValueError("Use unencoded IDs without a leading # in fragments.")
            if right in targets:
                issues[("ambiguous-bilingual-fragment", by_zh[zh], right)] += 1
            targets.add(right)
            for side, frag in ((zh, left), (by_zh[zh], right)):
                page = project_page(side, pages)
                if page is None:  # reported by the route coverage check
                    continue
                n = pages[page].ids[frag]
                if n > 1:
                    issues[("ambiguous-bilingual-fragment", page, frag)] += 1
                elif not n:
                    kind = "runtime-fragment-unverified" if pages[page].deferred else "missing-bilingual-fragment"
                    issues[(kind, page, frag)] += 1
    return routes


def dist_files(dist):
    """Never follow a symlink or junction to read assets outside the chosen build."""
    def fail(error):
        raise error

    for folder, dirs, files in os.walk(dist, onerror=fail):
        for names, check in ((dirs, stat.S_ISDIR), (files, stat.S_ISREG)):
            for name in names:
                file = Path(folder) / name
                info = file.lstat()
                if not check(info.st_mode) or getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT:
                    raise ValueError(f"Linked or special entry in dist: {file.relative_to(dist)}")
        yield from (Path(folder) / name for name in files)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dist", type=Path, help="Path to .vitepress/dist")
    parser.add_argument("--base", default="/", help="Configured base path, e.g. '/' or '/my-book/'")
    parser.add_argument("--clean-urls", action="store_true", help="Allow links to /page for page.html when the host serves cleanUrls")
    parser.add_argument("--report", type=Path, help="Optional TSV report output path")
    parser.add_argument("--allow-raster", action="store_true", help="Legacy projects where unrestricted raster was approved")
    parser.add_argument("--figure-manifest", type=Path, help="Verify source-figure coverage and exact rendered representations")
    parser.add_argument("--figures-out", type=Path,
                        help="New JSON outside dist listing each static article image candidate (requires lxml)")
    parser.add_argument(
        "--bilingual-map",
        type=Path,
        default=None,
        help="Optional .vitepress/bilingual-map.json path to verify every paired ZH/EN route exists in dist/",
    )
    args = parser.parse_args()
    if args.figure_manifest and args.allow_raster:
        parser.error("A figure manifest requires per-asset raster policy and cannot use --allow-raster.")

    dist = args.dist.resolve()
    if args.report:
        report = args.report.resolve()
        if report.is_relative_to(dist) or any(p and report == p.resolve() for p in (args.figure_manifest, args.bilingual_map)):
            parser.error("Write --report outside dist and separately from input manifests.")
    if args.figures_out:
        out = args.figures_out.resolve()
        if (out.is_relative_to(dist) or out.exists()
                or any(p and out == p.resolve() for p in (args.report, args.figure_manifest, args.bilingual_map))):
            parser.error("Use a new --figures-out file outside dist, separate from other inputs and outputs.")
    try:
        if not args.base.strip() or any(c in args.base for c in ":?#"):
            raise ValueError("Use a path such as / or /my-book/.")
        base = decoded_path(args.base if args.base.startswith("/") else "/" + args.base)
        if not base.endswith("/"):
            base += "/"
    except ValueError as error:
        parser.error(f"Invalid --base: {error}")

    if not dist.is_dir():
        print(f"ERROR: dist directory not found: {dist}")
        return 1

    issues: Counter[tuple[str, str, str]] = Counter()
    try:
        files = {f.relative_to(dist).as_posix(): f for f in sorted(dist_files(dist))}
    except (OSError, ValueError) as error:
        parser.exit(2, f"ERROR: Cannot inspect build: {error}\n")
    pages = {}
    for name, file in files.items():
        if file.suffix.lower() in RASTER_EXTS | {".svg"} and not file.stat().st_size:
            issues[("empty-image-file", "-", name)] += 1
        if name.lower().endswith((".html", ".htm")):
            try:
                pages[name] = Page(file)
            except UnicodeDecodeError:
                issues[("invalid-html-encoding", name, "Expected UTF-8")] += 1
    if "index.html" not in pages:
        issues[("missing-index", "-", "index.html")] += 1
    totals = verify_references(files, pages, base, args, issues)

    # SVG hygiene: check embedded <image> bitmaps and dark-mode prefers-color-scheme
    svg_files = [f for f in files.values() if f.suffix.lower() == ".svg"]
    svg_with_bitmap = []
    svg_no_dark = []
    for svg in svg_files:
        text = svg.read_text(encoding="utf-8", errors="ignore")
        if re.search(r"<(?:\w+:)?(?:fe)?image\b", text, re.I) or RASTER_DATA.search(text):
            svg_with_bitmap.append(svg.relative_to(dist).as_posix())
        if "prefers-color-scheme" not in text:
            svg_no_dark.append(svg.relative_to(dist).as_posix())

    rasters = [name for name, f in files.items() if f.suffix.lower() in RASTER_EXTS]

    print(f"HTML pages: {len(pages)}, SVG files: {len(svg_files)}, Raster files: {len(rasters)}, Checked refs: {dict(totals)}")
    print(f"SVG with embedded <image>: {len(svg_with_bitmap)}, SVG without prefers-color-scheme: {len(svg_no_dark)}")
    if svg_with_bitmap:
        print("  Embedded bitmap SVGs (first 5):", svg_with_bitmap[:5])
    if svg_no_dark:
        print("  No dark-mode SVGs (first 5):", svg_no_dark[:5])
    if rasters and not args.allow_raster:
        print("  Raster files in dist (first 5):", rasters[:5])

    inventory = None
    if args.figures_out:
        try:
            inventory = figure_inventory(files, pages, base)
        except (ImportError, OSError, ValueError) as error:
            parser.exit(2, f"ERROR: Cannot inventory figures: {error}\n")
    allowed = set()
    if args.figure_manifest:
        try:
            allowed = verify_figure_manifest(args.figure_manifest, files, base, pages, rasters, svg_with_bitmap, issues,
                                             inventory)
        except (ValueError, OSError, KeyError, TypeError, AttributeError) as error:
            parser.exit(2, f"ERROR: Invalid figure manifest: {error}\n")
    if not args.allow_raster:
        for path in sorted(set(rasters) - allowed):
            issues[("unapproved-raster", "-", path)] += 1
        for path in svg_with_bitmap:
            issues[("bitmap-in-svg", "-", path)] += 1

    if args.bilingual_map:
        if not args.bilingual_map.is_file():
            issues[("missing-bilingual-map", "-", str(args.bilingual_map))] += 1
        else:
            try:
                routes = paired_routes(args.bilingual_map, pages, issues)
                if not routes:
                    issues[("empty-bilingual-map", "-", str(args.bilingual_map))] += 1
                for route in sorted(routes):
                    if project_page(route, pages) is None:
                        issues[("missing-bilingual-route", "-", route)] += 1
                print(f"Checked bilingual routes: {len(routes)}")
            except (ValueError, OSError, TypeError, AttributeError) as error:
                parser.exit(2, f"ERROR: Invalid bilingual map: {error}\n")

    by_kind = Counter(kind for kind, _, _ in issues)
    print("Link/Fragment/Asset issues:", dict(by_kind))
    for kind in sorted(by_kind):
        samples = [(name, url) for k, name, url in issues if k == kind][:5]
        print(f"  {kind}: {samples}")

    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        with args.report.open("w", encoding="utf-8-sig", newline="") as out:
            writer = csv.writer(out, delimiter="\t")
            writer.writerow(("类别", "HTML 页面", "链接", "次数"))
            writer.writerows((*issue, count) for issue, count in sorted(issues.items()))
    if args.figures_out:
        inventory["findings"] = dict(by_kind)
        print("Static article image candidates:", dict(Counter(u["kind"] for u in inventory["uses"])))
        args.figures_out.parent.mkdir(parents=True, exist_ok=True)
        with args.figures_out.open("x", encoding="utf-8") as out:
            json.dump(inventory, out, ensure_ascii=False, indent=2)

    return 1 if issues else 0


if __name__ == "__main__":
    sys.exit(main())
