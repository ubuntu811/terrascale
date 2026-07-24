#!/usr/bin/env python3
"""
Recompute CSP script-src/style-src hashes for inline <script>/<style> blocks
under html/ and rewrite them straight into html/.htaccess.

External files (<script src=...>, <link rel="stylesheet">) never need a hash —
'self' already covers same-origin external files no matter how many exist, so
splitting app.js into more modules later needs no changes here. This only
matters for content that's genuinely inline in the HTML (currently just the
import map in index.html). Run it whenever inline script/style content
changes:

    python3 scripts/update_csp_hashes.py

No third-party dependencies — stdlib only.
"""
import base64
import hashlib
import re
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
HTML_DIR = REPO_ROOT / "html"
HTACCESS = HTML_DIR / ".htaccess"

# <script ...>...</script> or <style ...>...</style> whose opening tag has no
# src= attribute (i.e. genuinely inline content, not a reference to a file).
INLINE_BLOCK_RE = re.compile(
    rb'<(script|style)((?:(?!src=)[^>])*)>(.*?)</\1>',
    re.DOTALL | re.IGNORECASE,
)


def sha256_source(content: bytes) -> str:
    digest = hashlib.sha256(content).digest()
    return "sha256-" + base64.b64encode(digest).decode()


def find_inline_hashes():
    script_hashes, style_hashes = [], []
    for html_file in sorted(HTML_DIR.rglob("*.html")):
        data = html_file.read_bytes()
        for m in INLINE_BLOCK_RE.finditer(data):
            tag, content = m.group(1).lower(), m.group(3)
            if not content.strip():
                continue  # empty block, nothing to allow
            h = sha256_source(content)
            rel = html_file.relative_to(REPO_ROOT)
            (script_hashes if tag == b"script" else style_hashes).append((h, rel))
    return script_hashes, style_hashes


def replace_hashes_in_directive(csp: str, directive: str, new_hashes: list[str]) -> str:
    new_hashes = list(dict.fromkeys(new_hashes))  # dedupe, keep order
    parts = [p.strip() for p in csp.split(";") if p.strip()]
    out, found = [], False
    for part in parts:
        tokens = part.split()
        if tokens and tokens[0] == directive:
            found = True
            kept = [t for t in tokens if not t.startswith("'sha256-")]
            kept += [f"'{h}'" for h in new_hashes]
            out.append(" ".join(kept))
        else:
            out.append(part)
    if not found and new_hashes:
        out.append(directive + " " + " ".join(f"'{h}'" for h in new_hashes))
    return "; ".join(out)


def main():
    script_hashes, style_hashes = find_inline_hashes()

    print("Inline <script> blocks found:")
    for h, rel in script_hashes:
        print(f"  {rel}: '{h}'")
    print("Inline <style> blocks found:")
    for h, rel in style_hashes:
        print(f"  {rel}: '{h}'")
    if not script_hashes and not style_hashes:
        print("  (none)")

    text = HTACCESS.read_text()
    m = re.search(r'(Header always set Content-Security-Policy ")([^"]+)(")', text)
    if not m:
        raise RuntimeError(f"Could not find a CSP header line in {HTACCESS}")

    csp = m.group(2)
    csp = replace_hashes_in_directive(csp, "script-src", [h for h, _ in script_hashes])
    csp = replace_hashes_in_directive(csp, "style-src", [h for h, _ in style_hashes])
    new_text = text[: m.start(2)] + csp + text[m.end(2):]

    if new_text == text:
        print(f"\n{HTACCESS.relative_to(REPO_ROOT)} already up to date.")
        return

    HTACCESS.write_text(new_text)
    print(f"\nUpdated {HTACCESS.relative_to(REPO_ROOT)}:")
    print(f"  {csp}")


if __name__ == "__main__":
    main()
