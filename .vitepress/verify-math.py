"""Audit a static KaTeX edition. Compare rendered TeX with an independent previous build."""
from __future__ import annotations

import argparse
from collections import Counter
from difflib import SequenceMatcher
import json
from pathlib import Path
import re

from lxml import html

_SCRIPT = re.compile(r"(?:^|[/.-])(?:tex-(?:mml-)?(?:chtml|svg)|mathjax(?:@\d+)?)\b", re.I)
_SKIP = {"code", "pre", "textarea", "template", "noscript"}


def inspect_page(source):
    """One record per visual expression, not per accessibility branch."""
    if not re.search(r'katex|mjx-|mathjax|tex-(?:mml-)?(?:svg|chtml)', source, re.I):
        return [], []
    root = html.fromstring(source)
    records, errors = [], []
    for node in root.iter("span", "mjx-container", "script", "mjx-merror", "div"):
        classes = (node.get("class") or "").split()
        if node.tag in ("span", "div") and not {"katex", "katex-error", "MathJax"}.intersection(classes):
            continue
        if any(a.tag in _SKIP for a in node.iterancestors()):
            continue
        if node.tag == "script":
            if _SCRIPT.search(node.get("src", "")) or node.get("type", "").startswith("math/tex"):
                errors.append("legacy_math_script")
            continue
        if "katex-error" in classes or node.tag == "mjx-merror":
            errors.append("render_error")
            continue
        tex = node.get("data-tex")
        if node.tag == "mjx-container" or "MathJax" in classes:
            engine = "mathjax"
            display = node.get("display") in ("true", "block")
        else:
            engine = "katex"
            box = next((a for a in node.iterancestors()
                        if "katex-display" in (a.get("class") or "").split()), None)
            display = box is not None
            if tex is None and display:
                tex = box.get("data-tex")
            annotation = node.find('.//annotation[@encoding="application/x-tex"]')
            if annotation is not None:
                original = "".join(annotation.itertext()).strip()
                if tex is not None and tex.strip() != original:
                    errors.append("tex_source_conflict")
                if tex is None:
                    tex = original
            if not any("katex-html" in (child.get("class") or "").split() for child in node):
                errors.append("missing_visual_html")
        records.append((engine, "display" if display else "inline", (tex or "").strip()))
    return records, errors


def inventory(root):
    root = root.resolve(strict=True)
    if not root.is_dir():
        raise ValueError("Expected a build directory")
    pages = {}
    for p in sorted(root.rglob("*")):
        if p.is_symlink() or not p.resolve().is_relative_to(root):
            raise ValueError(f"Linked build entry {p}")
        if p.name != "404.html" and p.suffix.lower() in {".html", ".htm"} and p.is_file():
            pages[p.relative_to(root).as_posix()] = p
    if not pages:
        raise ValueError("No pages")
    return pages


def audit(dist, before=None):
    current = inventory(dist)
    prior = {}
    if before is not None:
        if before.resolve() == dist.resolve():
            raise ValueError("Use an independent previous build")
        prior = inventory(before)
    issues, changes, pages = [], [], []
    totals = Counter()
    for path in sorted(current.keys() | prior.keys()):
        new, errors = inspect_page(current[path].read_text(encoding="utf-8-sig")) if path in current else ([], [])
        old, previous = inspect_page(prior[path].read_text(encoding="utf-8-sig")) if path in prior else ([], [])
        a = [(kind, tex) for _, kind, tex in old]
        b = [(kind, tex) for _, kind, tex in new]
        info = dict(page=path, before=len(a), after=len(b), display=sum(k == "display" for k, _ in b),
                    katex=sum(engine == "katex" for engine, _, _ in new),
                    mathjax=sum(engine == "mathjax" for engine, _, _ in new))
        totals.update({k: v for k, v in info.items() if k != "page"})
        pages.append(info)
        if path not in current:
            errors.append("missing_page")
        if info["mathjax"]:
            errors.append("legacy_math_nodes")
        if any(not text for _, text in b):
            errors.append("missing_tex")
        if prior and any(not text for _, text in a):
            errors.append("baseline_tex_unavailable")
        if prior and previous:
            errors.append("baseline_render_review")
        if errors:
            issues.append(dict(page=path, reasons=dict(Counter(errors))))
        if not prior or a == b:
            continue
        for op, i, j, m, n in SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
            if op != "equal":
                changes.append(dict(page=path, operation=op, before_index=i+1, after_index=m+1,
                                    before=a[i:j], after=b[m:n]))
    summary = dict(totals, routes=len(current), before_routes=len(prior),
                   pages_with_math=sum(bool(p["after"]) for p in pages),
                   pages_with_changes=len({c["page"] for c in changes}), issues=len(issues))
    return dict(summary=summary, issues=issues, changes=changes, pages=pages,
                limits="按静态页面核对公式的顺序、类型、源码。差异需核对，无法证明底本正确或涵盖客户端动态内容。")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dist", type=Path)
    parser.add_argument("--before", type=Path, help="Previous static build, before migration")
    parser.add_argument("--json-out", required=True, type=Path)
    args = parser.parse_args()
    try:
        target = args.json_out.resolve()
        if target.suffix.lower() != ".json" or any(target.is_relative_to(d.resolve())
                                                   for d in [args.before, args.dist] if d):
            raise ValueError("Use a new .json report outside the builds")
        result = audit(args.dist, args.before)
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open("x", encoding="utf-8") as out:
            json.dump(result, out, ensure_ascii=False, indent=2)
            out.write("\n")
        print(json.dumps(result["summary"]))
        return int(bool(result["issues"] or result["changes"]))
    except (OSError, ValueError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    raise SystemExit(main())
