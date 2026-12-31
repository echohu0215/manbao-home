#!/usr/bin/env python3
"""Extract the timeline workbook into a lossless working JSON + original media.

Only the Python standard library is used. Derived/app-ready assets are produced
separately so the source workbook remains the single source of truth.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import shutil
from pathlib import Path
from zipfile import ZipFile
import xml.etree.ElementTree as ET


MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
XDR = "http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing"
A = "http://schemas.openxmlformats.org/drawingml/2006/main"
R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
ETC = "http://www.wps.cn/officeDocument/2017/etCustomData"
NS = {"m": MAIN, "xdr": XDR, "a": A, "r": R, "etc": ETC}

EXCEL_EPOCH = dt.datetime(1899, 12, 30)
IMAGE_RE = re.compile(r"ID_[A-F0-9]+")


def serial_to_iso(value: str) -> str:
    day = int(float(value))
    return (EXCEL_EPOCH + dt.timedelta(days=day)).strftime("%Y-%m-%d")


def read_shared_strings(zf: ZipFile) -> list[str]:
    root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
    return [
        "".join(t.text or "" for t in item.iter(f"{{{MAIN}}}t"))
        for item in root.findall("m:si", NS)
    ]


def read_comments(zf: ZipFile) -> dict[str, list[dict[str, str]]]:
    root = ET.fromstring(zf.read("xl/comments1.xml"))
    result: dict[str, list[dict[str, str]]] = {}
    for comment in root.findall(".//m:comment", NS):
        messages: list[dict[str, str]] = []
        author = ""
        chunks: list[str] = []

        def flush() -> None:
            nonlocal chunks
            text = "".join(chunks).strip()
            if author and text:
                messages.append({"author": author, "text": text})
            chunks = []

        for run in comment.findall(".//m:r", NS):
            text = "".join(t.text or "" for t in run.iter(f"{{{MAIN}}}t"))
            is_author = run.find("m:rPr/m:b", NS) is not None
            if is_author:
                flush()
                author = text.strip().rstrip(":").strip()
            else:
                chunks.append(text)
        flush()

        # Some WPS exports store a plain text node rather than rich runs.
        if not messages:
            plain = "".join(t.text or "" for t in comment.iter(f"{{{MAIN}}}t")).strip()
            if plain:
                messages.append({"author": "小屋来客", "text": plain})
        result[comment.get("ref", "")] = messages
    return result


def read_cell_images(zf: ZipFile) -> dict[str, dict]:
    root = ET.fromstring(zf.read("xl/cellimages.xml"))
    rel_root = ET.fromstring(zf.read("xl/_rels/cellimages.xml.rels"))
    rels = {x.get("Id"): x.get("Target") for x in rel_root}
    result: dict[str, dict] = {}
    for pic in root.findall(".//etc:cellImage", NS):
        prop = pic.find(".//xdr:cNvPr", NS)
        blip = pic.find(".//a:blip", NS)
        ext = pic.find(".//a:xfrm/a:ext", NS)
        if prop is None or blip is None:
            continue
        image_id = prop.get("name", "")
        result[image_id] = {
            "media": "xl/" + rels[blip.get(f"{{{R}}}embed", "")].lstrip("/"),
            "description": prop.get("descr", ""),
            "width_emu": int(ext.get("cx", "0")) if ext is not None else 0,
            "height_emu": int(ext.get("cy", "0")) if ext is not None else 0,
        }
    return result


def extract(source: Path, out_dir: Path) -> dict:
    out_dir.mkdir(parents=True, exist_ok=True)
    raw_media = out_dir / "raw_media"
    raw_media.mkdir(exist_ok=True)

    with ZipFile(source) as zf:
        shared = read_shared_strings(zf)
        comments = read_comments(zf)
        cell_images = read_cell_images(zf)
        sheet = ET.fromstring(zf.read("xl/worksheets/sheet1.xml"))
        sheet_rels = ET.fromstring(zf.read("xl/worksheets/_rels/sheet1.xml.rels"))
        rels = {x.get("Id"): x.get("Target") for x in sheet_rels}
        hyperlinks = {
            h.get("ref"): rels.get(h.get(f"{{{R}}}id"), "")
            for h in sheet.findall(".//m:hyperlinks/m:hyperlink", NS)
        }
        merges = [
            x.get("ref", "")
            for x in sheet.findall(".//m:mergeCells/m:mergeCell", NS)
        ]

        raw_rows: list[tuple[int, dict[str, str]]] = []
        for row in sheet.findall(".//m:sheetData/m:row", NS):
            row_number = int(row.get("r", "0"))
            values: dict[str, str] = {}
            for cell in row.findall("m:c", NS):
                ref = cell.get("r", "")
                col = re.match(r"[A-Z]+", ref).group()  # type: ignore[union-attr]
                cell_type = cell.get("t")
                node = cell.find("m:v", NS)
                formula = cell.find("m:f", NS)
                value = None if node is None else node.text
                if cell_type == "s" and value is not None:
                    value = shared[int(value)]
                if cell_type == "str" and formula is not None:
                    found = IMAGE_RE.search(formula.text or "")
                    value = f"[IMAGE:{found.group(0)}]" if found else (value or "")
                if value is not None and ref in hyperlinks:
                    values[f"{col}__url"] = hyperlinks[ref]
                if value:
                    values[col] = value
            if any(not key.endswith("__url") for key in values):
                raw_rows.append((row_number, values))

        referenced_media: set[str] = set()
        for info in cell_images.values():
            referenced_media.add(info["media"])
        for item in referenced_media:
            if item in zf.namelist():
                (raw_media / Path(item).name).write_bytes(zf.read(item))

    events: list[dict] = []
    current: dict | None = None
    sequence = 0

    def image_ids(values: dict[str, str]) -> list[tuple[str, str]]:
        found = []
        for col in ("B", "C", "D", "E", "F"):
            match = re.search(r"\[IMAGE:(ID_[A-F0-9]+)\]", values.get(col, ""))
            if match:
                found.append((col, match.group(1)))
        return found

    def attach_comments(event: dict, row_number: int, values: dict[str, str]) -> None:
        for col in ("B", "C", "D", "E", "F"):
            for message in comments.get(f"{col}{row_number}", []):
                event["comments"].append({**message, "cell": f"{col}{row_number}"})

    for row_number, values in raw_rows:
        if row_number <= 4:
            continue
        raw_date = values.get("A")
        if raw_date:
            sequence += 1
            iso = serial_to_iso(raw_date) if re.fullmatch(r"\d+(\.\d+)?", raw_date) else raw_date
            current = {
                "id": f"moment-{sequence:03d}",
                "source_row": row_number,
                "date": iso,
                "sort_date": iso,
                "date_label": iso.replace("-", "."),
                "date_precision": "day",
                "source_date": raw_date,
                "date_note": "",
                "story": values.get("B", "").strip(),
                "extra": values.get("C", "").strip(),
                "source_url": values.get("C__url", ""),
                "comments": [],
                "media": [],
                "source_rows": [row_number],
            }
            events.append(current)
        if current is None:
            continue

        row_images = image_ids(values)
        if row_number == current["source_row"]:
            for _, image_id in row_images:
                current["media"].append(
                    {"image_id": image_id, "label": current["extra"]}
                )
        else:
            current["source_rows"].append(row_number)
            row_story = values.get("B", "").strip()
            row_extra = values.get("C", "").strip()
            if row_story:
                current["story"] += ("\n\n" if current["story"] else "") + row_story
            if row_story and row_extra and not row_images:
                current["extra"] += (" / " if current["extra"] else "") + row_extra
            for _, image_id in row_images:
                current["media"].append(
                    {"image_id": image_id, "label": row_extra or current["extra"]}
                )
            if values.get("C__url"):
                current.setdefault("extra_urls", []).append(values["C__url"])
        attach_comments(current, row_number, values)

    # Normalize the few cells that are not plain Excel dates. Keep source text
    # alongside the presentation date so the transformation stays auditable.
    for event in events:
        if event["source_row"] == 27 and event["date"] == "2026-06-29":
            event["source_date"] = event["date"]
            event["date"] = "2024-06-29"
            event["sort_date"] = "2024-06-29"
            event["date_label"] = "2024.06.29"
            event["date_precision"] = "day"
            event["date_note"] = "原表为 2026.06.29；按相邻节点与 PMRC 赛事时间校正为 2024.06.29"
            continue
        raw_date = event["source_date"]
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", raw_date):
            continue
        if raw_date.startswith("2024/10"):
            event.update(
                date="2024-10-15",
                sort_date="2024-10-15",
                date_label="2024.10 · 具体日期不详",
                date_precision="month",
                date_note="原表仅记录到 2024.10，排序时放在当月月中",
            )
        elif raw_date.startswith("2026/2/7"):
            event.update(
                date="2026-02-07",
                sort_date="2026-02-07",
                date_label="2026.02.07 起 · 多场合集",
                date_precision="range",
                date_note="原表记录 2026.02.07 起春季赛常规赛多个互动日期，按首日排序",
            )

    events.sort(key=lambda e: (e["sort_date"], e["source_row"]))
    for index, event in enumerate(events, 1):
        event["id"] = f"moment-{index:03d}"
        for media_index, media in enumerate(event["media"], 1):
            info = cell_images.get(media["image_id"])
            if not info:
                media["error"] = "image id not found"
                continue
            media["source_file"] = Path(info["media"]).name
            media["description"] = info["description"]
            media["aspect"] = round(
                info["width_emu"] / info["height_emu"], 4
            ) if info["height_emu"] else 0
            media["filename"] = f"{event['id']}-{media_index:02d}{Path(info['media']).suffix}"

    result = {
        "source": source.name,
        "title": raw_rows[0][1].get("A", "").strip() if raw_rows else "",
        "notice": raw_rows[1][1].get("A", "").strip() if len(raw_rows) > 1 else "",
        "extracted": {
            "events": len(events),
            "image_references": sum(len(e["media"]) for e in events),
            "comments": sum(len(e["comments"]) for e in events),
            "source_links": sum(bool(e["source_url"]) for e in events),
        },
        "merges": merges,
        "cell_images": len(cell_images),
        "events": events,
    }
    (out_dir / "extracted.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return result


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("--out", type=Path, default=Path("/tmp/qhc-research"))
    args = parser.parse_args()
    result = extract(args.source.resolve(), args.out)
    print(json.dumps(result["extracted"], ensure_ascii=False, indent=2))
    print(f"Saved to {args.out / 'extracted.json'}")


if __name__ == "__main__":
    main()
