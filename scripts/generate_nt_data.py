#!/usr/bin/env python3
from __future__ import annotations

import html as html_lib
import json
import re
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from bs4 import BeautifulSoup


BOOKS = [
    {"order": 1, "bx": 40, "name": "馬太福音"},
    {"order": 2, "bx": 41, "name": "馬可福音"},
    {"order": 3, "bx": 42, "name": "路加福音"},
    {"order": 4, "bx": 43, "name": "約翰福音"},
    {"order": 5, "bx": 44, "name": "使徒行傳"},
    {"order": 6, "bx": 45, "name": "羅馬書"},
    {"order": 7, "bx": 46, "name": "哥林多前書"},
    {"order": 8, "bx": 47, "name": "哥林多後書"},
    {"order": 9, "bx": 48, "name": "加拉太書"},
    {"order": 10, "bx": 49, "name": "以弗所書"},
    {"order": 11, "bx": 50, "name": "腓立比書"},
    {"order": 12, "bx": 51, "name": "歌羅西書"},
    {"order": 13, "bx": 52, "name": "帖撒羅尼迦前書"},
    {"order": 14, "bx": 53, "name": "帖撒羅尼迦後書"},
    {"order": 15, "bx": 54, "name": "提摩太前書"},
    {"order": 16, "bx": 55, "name": "提摩太後書"},
    {"order": 17, "bx": 56, "name": "提多書"},
    {"order": 18, "bx": 57, "name": "腓利門書"},
    {"order": 19, "bx": 58, "name": "希伯來書"},
    {"order": 20, "bx": 59, "name": "雅各書"},
    {"order": 21, "bx": 60, "name": "彼得前書"},
    {"order": 22, "bx": 61, "name": "彼得後書"},
    {"order": 23, "bx": 62, "name": "約翰一書"},
    {"order": 24, "bx": 63, "name": "約翰二書"},
    {"order": 25, "bx": 64, "name": "約翰三書"},
    {"order": 26, "bx": 65, "name": "猶大書"},
    {"order": 27, "bx": 66, "name": "啟示錄"},
]

ROOT = Path(__file__).resolve().parents[1]
OUT_FILE = ROOT / "data" / "nt-data.js"
BASE_URL = "https://recoveryversion.twgbr.org/Style0A/026/outline_List.php?Bx={bx}"


def fetch(url: str) -> str:
    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Codex quiz builder)",
        },
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.read().decode("utf-8", errors="ignore")


def clean_text(value: str) -> str:
    value = html_lib.unescape(value)
    value = value.replace("\xa0", " ")
    value = re.sub(r"\s+", " ", value)
    return value.strip()


def parse_outline(html: str) -> list[dict]:
    rows = re.findall(r"<tr height=10>(.*?)</tr>", html, flags=re.S)
    outline: list[dict] = []

    for row_html in rows:
        fragment = f"<table><tr height=10>{row_html}</tr></table>"
        soup = BeautifulSoup(fragment, "html.parser")
        tr = soup.find("tr")
        if tr is None:
            continue

        cells = tr.find_all("td", recursive=False)
        if len(cells) < 2:
            continue

        marker = clean_text(cells[-2].get_text(" ", strip=True))
        raw_text = html_lib.unescape(cells[-1].get_text("", strip=True))
        raw_text = raw_text.replace("\xa0", " ")

        if not marker or len(marker) > 12:
            continue
        split_match = re.match(r"^(.*?)[　 ]+(.+)$", raw_text)
        if not split_match:
            continue

        title, range_text = split_match.groups()
        title = clean_text(title)
        range_text = clean_text(range_text)
        if not title or not range_text:
            continue

        outline.append(
            {
                "marker": marker,
                "title": title,
                "range": range_text,
                "level": len(cells) - 1,
            }
        )

    return outline


def main() -> None:
    books: list[dict] = []

    for book in BOOKS:
        url = BASE_URL.format(bx=book["bx"])
        html = fetch(url)
        outline = parse_outline(html)
        if not outline:
            raise RuntimeError(f"No outline rows parsed for {book['name']} ({url})")

        books.append(
            {
                "id": f"book-{book['bx']}",
                "order": book["order"],
                "bx": book["bx"],
                "name": book["name"],
                "sourceUrl": url,
                "outline": outline,
            }
        )
        print(f"{book['order']:02d} {book['name']}: {len(outline)} outline rows")

    payload = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "books": books,
    }

    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUT_FILE.write_text(
        "window.NT_DATA = "
        + json.dumps(payload, ensure_ascii=False, indent=2)
        + ";\n",
        encoding="utf-8",
    )

    print(f"Wrote {OUT_FILE}")


if __name__ == "__main__":
    main()
