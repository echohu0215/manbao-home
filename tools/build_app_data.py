#!/usr/bin/env python3
"""Turn extracted workbook data into the optimized data and image assets used
by the mobile H5. The source workbook is never modified.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
from pathlib import Path

from PIL import Image, ImageOps


TITLE_OVERRIDES = {
    "moment-004": "第一次组排",
    "moment-005": "主动加了好友",
    "moment-006": "线下去找他",
    "moment-008": "电梯里的聊天",
    "moment-009": "后台比手掌大小",
    "moment-010": "想和青稚杀穿世界赛",
    "moment-012": "合影时趴在肩头",
    "moment-013": "集训里慢慢变熟",
    "moment-016": "公主抱与手拉手",
    "moment-017": "彩排时的背后抱",
    "moment-019": "手包着手玩手机",
    "moment-021": "去他的直播间串门",
    "moment-022": "定妆照拍摄：你画我猜",
    "moment-023": "限定蓝发来串门",
    "moment-024": "后台讲悄悄话",
    "moment-025": "“不能压力花花”",
    "moment-026": "第一次给他过生日",
    "moment-029": "又来童家堡蹭饭",
    "moment-030": "花花到天霸蹭饭",
    "moment-031": "赶来直播间串门",
    "moment-033": "花花说青稚是最好的朋友",
    "moment-035": "面对面坐着采访",
    "moment-036": "“考拉抱”返场",
    "moment-038": "扒着车窗的环抱",
    "moment-040": "叠叠乐与“可爱人设”",
    "moment-043": "“别哭别哭”",
    "moment-044": "“看你了”",
    "moment-047": "全明星拍摄花絮",
    "moment-049": "“青花瓷是什么？”",
    "moment-053": "不吃鱼与不吃牛肉",
    "moment-060": "连麦时约饭",
    "moment-065": "找他吃饭",
    "moment-066": "天霸童家堡再打歼灭",
    "moment-067": "低谷时的小声安慰",
    "moment-076": "连麦 OB 全球总决赛",
    "moment-077": "约饭与“忐忑英语”",
    "moment-078": "蓝肌贴环抱",
    "moment-088": "季后赛合体 OB · Day1",
    "moment-089": "季后赛合体 OB · Day2",
    "moment-090": "季后赛合体 OB · Day3",
    "moment-092": "花花视角的双排 OB",
    "moment-093": "花花夸 qzz 唱歌好听",
    "moment-096": "总决赛媒体群访",
    "moment-100": "细数花花的好",
    "moment-101": "冠军是留给努力的人",
    "moment-102": "转会期里的真心话",
    "moment-108": "香港邀请赛 · Day3",
    "moment-113": "“不给我点奶茶吗？”",
    "moment-114": "天霸童家堡再打歼灭",
    "moment-122": "小鸡发卡与椰子水",
    "moment-125": "七夕水友赛",
    "moment-126": "七夕情感解忧铺",
    "moment-127": "1413 = 1314 + 99",
    "moment-128": "又一次天霸童家堡歼灭",
    "moment-136": "猜歌词猜到青花瓷",
    "moment-137": "花稚运动会 · qzz 视角",
    "moment-143": "“我允许你有终身讲话权”",
    "moment-145": "“出门要带上花花”",
    "moment-146": "校园小尬剧 Vlog",
    "moment-148": "看见难过的 qzz",
    "moment-149": "“花花至少得给我吧？”",
    "moment-163": "“稚神，我们会努力的”",
    "moment-159": "“我的我的我的”",
    "moment-160": "“偏向哪边不用明说”",
    "moment-161": "“听你声音有点感冒啊”",
    "moment-162": "《精英百炼》采访",
    "moment-164": "关于“一直和永远”",
    "moment-166": "假发直播里的弹幕传话",
    "moment-168": "“我都知道他在干什么”",
    "moment-173": "“没有一直和永远”",
    "moment-171": "春决 Vlog：打打闹闹",
    "moment-177": "“别给他补”",
    "moment-181": "后台坐在一起",
    "moment-182": "“怎么是天霸跟 TT 在打？”",
    "moment-183": "媒体日互换礼物",
    "moment-184": "“只要听到你的声音”",
    "moment-188": "上线第二天就用上",
    "moment-190": "“我有一个朋友也叫花花”",
    "moment-193": "出发 G 赛前的最后一次直播",
    "moment-194": "用上同款 FMVP 枪皮",
    "moment-195": "“粉丝们请和好”",
    "moment-196": "PMGC 全球总决赛 · Day2",
    "moment-200": "选人之后的下播闲聊",
    "moment-202": "互换 FMVP 枪皮",
    "moment-203": "“不是糖，但太搞笑了”",
    "moment-204": "2026 刺激杯决赛日",
}

GENERIC_EXTRA = {
    "花絮",
    "搬运工",
    "切片",
    "采访",
    "Vlog",
    "vlog",
    "原图",
}

COVER_INDEX = {
    "moment-028": 2,
    "moment-054": 1,
    "moment-069": 1,
    "moment-078": 2,
    "moment-094": 2,
    "moment-107": 1,
    "moment-113": 2,
    "moment-120": 2,
    "moment-121": 1,
    "moment-122": 3,
    "moment-126": 1,
    "moment-131": 1,
    "moment-132": 1,
    "moment-134": 1,
    "moment-140": 1,
    "moment-147": 1,
    "moment-153": 1,
    "moment-154": 1,
    "moment-180": 1,
    "moment-186": 1,
    "moment-187": 1,
}

CHAPTERS = [
    {
        "id": "prologue",
        "ordinal": "01",
        "title": "序章 · 故事刚翻页",
        "shortTitle": "故事刚翻页",
        "period": "2023.09 — 2024.05",
        "description": "一句生日祝福、一次隔空合影，再到第一次组排。",
        "accent": "#F17F6D",
        "soft": "#FFE2DA",
        "start": "2023-09-01",
        "end": "2024-05-31",
        "cover": {"id": "moment-003", "image": 1},
    },
    {
        "id": "closer",
        "ordinal": "02",
        "title": "慢慢靠近",
        "shortTitle": "慢慢靠近",
        "period": "2024.06 — 2024.12",
        "description": "集训、比赛、双排和直播间，同框越来越多。",
        "accent": "#E7A83A",
        "soft": "#FFF0C9",
        "start": "2024-06-01",
        "end": "2024-12-31",
        "cover": {"id": "moment-028", "image": 2},
    },
    {
        "id": "everyday",
        "ordinal": "03",
        "title": "常常见面",
        "shortTitle": "常常见面",
        "period": "2025.01 — 2025.05",
        "description": "约饭、连麦、后台和金色雨，日常被一页页写下。",
        "accent": "#68ACCF",
        "soft": "#DDF2FA",
        "start": "2025-01-01",
        "end": "2025-05-31",
        "cover": {"id": "moment-078", "image": 2},
    },
    {
        "id": "summer",
        "ordinal": "04",
        "title": "一起闹的夏天",
        "shortTitle": "一起闹的夏天",
        "period": "2025.06 — 2025.08",
        "description": "香港邀请赛、七夕水友赛、猎人争霸赛，热闹都在这个夏天。",
        "accent": "#F09575",
        "soft": "#FFE6D9",
        "start": "2025-06-01",
        "end": "2025-08-31",
        "cover": {"id": "moment-120", "image": 2},
    },
    {
        "id": "same-road",
        "ordinal": "05",
        "title": "风雨同路",
        "shortTitle": "风雨同路",
        "period": "2025.09 — 2025.12",
        "description": "有生日祝福、全明星红毯，也有低谷时的陪伴。",
        "accent": "#8E9DCD",
        "soft": "#E8EBFA",
        "start": "2025-09-01",
        "end": "2025-12-31",
        "cover": {"id": "moment-147", "image": 1},
    },
    {
        "id": "next-page",
        "ordinal": "06",
        "title": "下一页，仍在同路",
        "shortTitle": "下一页，仍在同路",
        "period": "2026.01 — 2026.12",
        "description": "从春季赛到全球总决赛，继续把新的章节收好。",
        "accent": "#78A98B",
        "soft": "#E3F1E5",
        "start": "2026-01-01",
        "end": "2026-12-31",
        "cover": {"id": "moment-180", "image": 1},
    },
]

COLLECTIONS = [
    {
        "id": "starter",
        "title": "入坑必看",
        "subtitle": "从第一页开始",
        "description": "从第一次见面到一次次并肩，十页读懂这间小屋。",
        "accent": "#F17F6D",
        "soft": "#FFE2DA",
        "cover": {"id": "moment-131", "image": 1},
        "ids": [
            "moment-003",
            "moment-004",
            "moment-012",
            "moment-016",
            "moment-078",
            "moment-099",
            "moment-106",
            "moment-131",
            "moment-180",
            "moment-186",
        ],
    },
    {
        "id": "golden-rain",
        "title": "金色雨与双子星",
        "subtitle": "赛场上的并肩",
        "description": "有安慰，有撑腰，也有赛场上全力以赴的较量。",
        "accent": "#E7A83A",
        "soft": "#FFF0C9",
        "cover": {"id": "moment-099", "image": 1},
        "ids": [
            "moment-099",
            "moment-100",
            "moment-101",
            "moment-108",
            "moment-131",
            "moment-132",
            "moment-134",
            "moment-188",
            "moment-198",
            "moment-199",
            "moment-200",
            "moment-201",
            "moment-202",
        ],
    },
    {
        "id": "summer-candy",
        "title": "夏天的糖",
        "subtitle": "热闹的 2025 盛夏",
        "description": "双排、约饭、后台和七夕，把热闹的夏天收在一起。",
        "accent": "#68ACCF",
        "soft": "#DDF2FA",
        "cover": {"id": "moment-078", "image": 2},
        "ids": [
            "moment-070",
            "moment-074",
            "moment-077",
            "moment-078",
            "moment-094",
            "moment-099",
            "moment-106",
            "moment-107",
            "moment-112",
            "moment-113",
            "moment-116",
            "moment-120",
            "moment-121",
            "moment-122",
            "moment-125",
            "moment-126",
        ],
    },
    {
        "id": "allstar-night",
        "title": "星光集结夜",
        "subtitle": "2025 全明星",
        "description": "从集结夜红毯到领奖台，把星光闪闪的四天收好。",
        "accent": "#8E9DCD",
        "soft": "#E8EBFA",
        "cover": {"id": "moment-153", "image": 1},
        "ids": ["moment-153", "moment-154", "moment-155", "moment-156"],
    },
    {
        "id": "same-road",
        "title": "风雨同路",
        "subtitle": "认真说出的相信",
        "description": "当赛场有高低，那句“一起加油”就显得很重。",
        "accent": "#78A98B",
        "soft": "#E3F1E5",
        "cover": {"id": "moment-147", "image": 1},
        "ids": [
            "moment-108",
            "moment-125",
            "moment-126",
            "moment-131",
            "moment-132",
            "moment-134",
            "moment-147",
            "moment-148",
            "moment-186",
            "moment-187",
        ],
    },
    {
        "id": "next-page",
        "title": "下一页，仍在同路",
        "subtitle": "2026 新章节",
        "description": "从春季赛到全球总决赛，把 2026 年的新章节一一收好。",
        "accent": "#F09575",
        "soft": "#FFE6D9",
        "cover": {"id": "moment-180", "image": 1},
        "ids": [
            "moment-159",
            "moment-163",
            "moment-168",
            "moment-171",
            "moment-174",
            "moment-179",
            "moment-180",
            "moment-184",
            "moment-185",
            "moment-186",
            "moment-187",
            "moment-188",
            "moment-194",
            "moment-195",
            "moment-196",
            "moment-198",
            "moment-199",
            "moment-201",
            "moment-202",
            "moment-203",
            "moment-204",
        ],
    },
]

SPOTLIGHTS = [
    {"id": "moment-003", "image": 1},
    {"id": "moment-016", "image": 1},
    {"id": "moment-054", "image": 1},
    {"id": "moment-078", "image": 2},
    {"id": "moment-099", "image": 1},
    {"id": "moment-103", "image": 1},
    {"id": "moment-106", "image": 1},
    {"id": "moment-112", "image": 1},
    {"id": "moment-120", "image": 2},
    {"id": "moment-121", "image": 1},
    {"id": "moment-131", "image": 1},
    {"id": "moment-132", "image": 1},
    {"id": "moment-134", "image": 1},
    {"id": "moment-140", "image": 1},
    {"id": "moment-147", "image": 1},
    {"id": "moment-154", "image": 1},
    {"id": "moment-180", "image": 1},
    {"id": "moment-186", "image": 1},
    {"id": "moment-187", "image": 1},
]

QUOTES = [
    {
        "momentId": "moment-186",
        "text": "你不是让我拍拍风景吗，你就是我的风景。",
        "speaker": "qzz",
        "context": "2026.08.13 · 机场偶遇",
    },
    {
        "momentId": "moment-001",
        "text": "新的一岁，希望你在亚运赛场上赢得荣耀，为国争光。",
        "speaker": "qzz 的生日祝福",
        "context": "2023.09.12",
    },
    {
        "momentId": "moment-010",
        "text": "但是我感觉，我跟青稚能把世界赛杀穿。",
        "speaker": "花花",
        "context": "2024.05.20 · 出征仪式",
    },
    {
        "momentId": "moment-101",
        "text": "冠军是留给努力的人。",
        "speaker": "花花",
        "context": "2025.05.21 · 他说是青稚教给他的",
    },
    {
        "momentId": "moment-131",
        "text": "我一定会努力，和你一起杀穿世界赛。",
        "speaker": "《风雨同路》短片文案",
        "context": "2025.09.19",
    },
    {
        "momentId": "moment-132",
        "text": "我们一起加油。",
        "speaker": "qzz",
        "context": "2025.09.22 · 小红书",
    },
    {
        "momentId": "moment-134",
        "text": "他是我最信任的朋友。",
        "speaker": "花花",
        "context": "2025.09.29 · 拍摄花絮",
    },
    {
        "momentId": "moment-126",
        "text": "七夕怎么不放青花瓷，不沾边啊这个。",
        "speaker": "花花",
        "context": "2025.08.29 · 七夕活动",
    },
    {
        "momentId": "moment-199",
        "text": "那就，青稚吧。",
        "speaker": "花花",
        "context": "2026.12.18 · 单挑王选人",
    },
    {
        "momentId": "moment-185",
        "text": "过两天又要见面了，陈玉萌，又要见面了。",
        "speaker": "花花",
        "context": "2026.08.02 · qzz 生日直播",
    },
]


def compact(text: str) -> str:
    return re.sub(r"\s+", " ", text or "").strip()


def clean_url(value: str) -> str:
    if not value:
        return ""
    match = re.search(r"https?://[^\s，。；]+", value)
    return match.group(0).rstrip(".,;，。；") if match else ""


def derive_title(moment: dict) -> str:
    if moment["id"] in TITLE_OVERRIDES:
        return TITLE_OVERRIDES[moment["id"]]
    extra = moment.get("extra", "").strip()
    first = compact(extra.splitlines()[0] if extra else "")
    first = re.sub(r"[（(]\s*(上|下|完整版)?\s*$", "", first).strip("（(")
    if first and first not in GENERIC_EXTRA and not first.startswith("Day"):
        return first[:24]
    story_lines = [line.strip(" /") for line in moment.get("story", "").splitlines() if line.strip()]
    if story_lines:
        candidate = story_lines[0]
        candidate = re.split(r"[，。！？；]|——", candidate)[0].strip("“”\" ")
        if len(candidate) > 18:
            candidate = candidate[:18]
        return candidate or "未命名的一页"
    return first or "未命名的一页"


def derive_tags(text: str) -> list[str]:
    source = text.lower()
    rules = [
        ("赛场", ["比赛", "决赛", "季后赛", "常规赛", "周决", "歼灭", "邀请赛", "全球总决赛", "单挑", "阵营", "全明星", "运动会", "冠军", "fmvp", "ob"]),
        ("直播", ["直播", "啵啵间", "回放", "弹幕", "开播", "连麦", "水友赛", "首播", "ob"]),
        ("影像", ["花絮", "vlog", "宣传片", "短片", "拍摄", "采访", "纪录片", "手势舞", "小尬剧", "短剧"]),
        ("干饭", ["约饭", "饭局", "吃饭", "小龙虾", "奶茶", "零食", "椰子", "烤匠", "宵夜", "蹭饭"]),
        ("游戏", ["双排", "四排", "组排", "打游戏", "特训岛", "组队", "枪皮", "试训"]),
        ("社交动态", ["微博", "小红书", "抖音", "评论", "发博", "发文"]),
    ]
    tags = [label for label, keys in rules if any(key in source for key in keys)]
    if not tags:
        tags.append("日常")
    return tags[:3]


def optimize_image(
    source: Path,
    destination: Path,
    max_width: int = 1440,
    quality: int = 82,
) -> tuple[int, int]:
    destination.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(source) as original:
        image = ImageOps.exif_transpose(original)
        if image.width > max_width:
            new_height = round(image.height * max_width / image.width)
            image = image.resize((max_width, new_height), Image.Resampling.LANCZOS)
        if image.mode not in ("RGB", "RGBA"):
            image = image.convert("RGB")
        # JPEG-style source images become RGB; alpha screenshots keep RGBA.
        save_kwargs = dict(format="WEBP", quality=quality, method=6)
        if image.mode == "RGBA":
            save_kwargs.update(alpha_quality=quality)
        else:
            save_kwargs.update(optimize=True)
        image.save(destination, **save_kwargs)
        return image.width, image.height


def find_media(moment: dict, image_number: int) -> dict | None:
    images = moment.get("images", [])
    if not images:
        return None
    index = image_number - 1
    if index < 0 or index >= len(images):
        index = 0
    return images[index]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--extracted", type=Path, default=Path("/tmp/qhc-research/extracted.json"))
    parser.add_argument("--raw-media", type=Path, default=Path("/tmp/qhc-research/raw_media"))
    parser.add_argument("--project", type=Path, default=Path(__file__).resolve().parents[1])
    args = parser.parse_args()

    extracted = json.loads(args.extracted.read_text(encoding="utf-8"))
    project = args.project.resolve()
    asset_dir = project / "assets" / "moments"
    asset_dir.mkdir(parents=True, exist_ok=True)
    thumb_dir = asset_dir / "thumbs"
    thumb_dir.mkdir(parents=True, exist_ok=True)
    data_dir = project / "data"
    data_dir.mkdir(exist_ok=True)

    moments: list[dict] = []
    total_images = 0
    for raw in extracted["events"]:
        # Three date-only placeholder rows carry no story, media or comments.
        if not raw.get("story") and not raw.get("media") and not raw.get("comments"):
            continue
        moment = dict(raw)
        moment.pop("media", None)
        moment["title"] = derive_title(raw)
        moment["story"] = raw.get("story", "").strip()
        moment["extra"] = raw.get("extra", "").strip()
        moment["source_url"] = clean_url(raw.get("source_url", ""))
        moment["extra_urls"] = [clean_url(url) for url in raw.get("extra_urls", []) if clean_url(url)]
        moment["tags"] = derive_tags(f"{moment['title']} {moment['extra']} {moment['story']}")
        moment["date_note"] = raw.get("date_note", "")
        moment["images"] = []
        moment["comments"] = []
        for comment in raw.get("comments", []):
            author = comment["author"]
            if re.fullmatch(r"WPS_\d+", author) or author == "微信用户":
                author = "小屋来客"
            digest = hashlib.md5(author.encode("utf-8")).hexdigest()
            moment["comments"].append(
                {
                    "author": author,
                    "text": comment["text"].strip(),
                    "cell": comment.get("cell", ""),
                    "tone": int(digest[:2], 16) % 6,
                }
            )

        for image_index, media in enumerate(raw.get("media", []), 1):
            source_file = args.raw_media / media["source_file"]
            output_name = f"{moment['id']}-{image_index:02d}.webp"
            target = asset_dir / output_name
            if not target.exists():
                width, height = optimize_image(source_file, target)
            else:
                with Image.open(target) as existing:
                    width, height = existing.size
            thumb_name = f"{moment['id']}-{image_index:02d}.webp"
            thumb_target = thumb_dir / thumb_name
            if not thumb_target.exists():
                # Cards and timeline previews are at most ~330 CSS pixels wide.
                # A 640px image stays crisp on 2x phones while cutting transfer
                # weight by roughly two thirds; detail pages keep the full image.
                optimize_image(target, thumb_target, max_width=640, quality=72)
            moment["images"].append(
                {
                    "src": f"assets/moments/{output_name}",
                    "thumb": f"assets/moments/thumbs/{thumb_name}",
                    "width": width,
                    "height": height,
                    "aspect": round(width / height, 4),
                    "label": compact(media.get("label", "")),
                    "position": image_index,
                }
            )
            total_images += 1

        preferred = COVER_INDEX.get(moment["id"], 1)
        cover = find_media(moment, preferred)
        moment["cover"] = cover
        moment["hasMedia"] = bool(moment["images"])
        moment["hasComments"] = bool(moment["comments"])
        moment["hasSource"] = bool(moment["source_url"])
        moment["commentCount"] = len(moment["comments"])
        moment["mediaCount"] = len(moment["images"])
        moments.append(moment)

    by_id = {moment["id"]: moment for moment in moments}
    by_row = {moment["source_row"]: moment for moment in moments}

    # A bright, readable first image is preferred on cards with several assets.
    for raw_id, preferred in COVER_INDEX.items():
        moment = by_id.get(raw_id)
        if moment and moment["images"]:
            moment["cover"] = find_media(moment, preferred)

    for chapter in CHAPTERS:
        members = [m for m in moments if chapter["start"] <= m["sort_date"] <= chapter["end"]]
        chapter["momentIds"] = [m["id"] for m in members]
        chapter["count"] = len(members)
        cover_media = find_media(by_id[chapter["cover"]["id"]], chapter["cover"]["image"])
        chapter["coverImage"] = cover_media

    highlight_ids: set[str] = set()
    for collection in COLLECTIONS:
        collection["ids"] = [moment_id for moment_id in collection["ids"] if moment_id in by_id]
        collection["count"] = len(collection["ids"])
        cover_media = find_media(by_id[collection["cover"]["id"]], collection["cover"]["image"])
        collection["coverImage"] = cover_media
        highlight_ids.update(collection["ids"])

    for moment in moments:
        moment["chapterId"] = next(
            chapter["id"] for chapter in CHAPTERS if moment["id"] in chapter["momentIds"]
        )
        moment["highlight"] = moment["id"] in highlight_ids

    spotlight_results = []
    for spotlight in SPOTLIGHTS:
        moment = by_id.get(spotlight["id"])
        image = find_media(moment, spotlight["image"]) if moment else None
        if moment and image:
            spotlight_results.append(
                {
                    "id": spotlight["id"],
                    "image": image,
                    "title": moment["title"],
                    "dateLabel": moment["date_label"],
                    "excerpt": compact(moment["story"])[:68],
                    "imageCount": len(moment["images"]),
                }
            )

    chapters_public = []
    for chapter in CHAPTERS:
        chapters_public.append({key: value for key, value in chapter.items() if key not in ("start", "end")})
    collections_public = []
    for collection in COLLECTIONS:
        # Keep the curated member ids so the timeline can open a collection
        # directly and the static client never has to duplicate that mapping.
        collections_public.append(dict(collection))

    date_start = min(m["sort_date"] for m in moments)
    date_end = max(m["sort_date"] for m in moments)
    # The two theme quotes can call out a first/last range on collections too.
    for quote in QUOTES:
        moment = by_id.get(quote["momentId"])
        quote["momentId"] = moment["id"] if moment else quote["momentId"]

    payload = {
        "meta": {
            "name": "馒包之家",
            "tagline": "花稚 · 时光收藏馆",
            "description": "把每一次并肩，都好好收进小屋里。",
            "sourceTitle": extracted["title"],
            "sourceFile": extracted["source"],
            "sourceNotice": extracted["notice"],
            "credit": "@饭饭只兔",
            "counts": {
                "moments": len(moments),
                "images": total_images,
                "comments": sum(m["commentCount"] for m in moments),
                "links": sum(m["hasSource"] for m in moments),
                "chapters": len(chapters_public),
                "collections": len(collections_public),
                "days": 1205,
            },
            "dateStart": date_start.replace("-", "."),
            "dateEnd": date_end.replace("-", "."),
            "updatedThrough": "2026.12.29",
            "sourceNodes": len(extracted["events"]),
            "omittedEmptyNodes": len(extracted["events"]) - len(moments),
        },
        "chapters": chapters_public,
        "collections": collections_public,
        "spotlights": spotlight_results,
        "quotes": [quote for quote in QUOTES if quote["momentId"] in by_id],
        "moments": moments,
    }
    js = "window.MANBAO_DATA = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n"
    js = js.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    (data_dir / "manbao-data.js").write_text(js, encoding="utf-8")

    # The home/about views only need a compact summary. Keeping this separate
    # lets the first screen render before the full 200-moment archive arrives.
    recent_source = [moment for moment in moments if moment.get("cover")][-4:][::-1]
    bootstrap_chapters = []
    for chapter in chapters_public:
        bootstrap_chapters.append(
            {
                key: value
                for key, value in chapter.items()
                if key != "momentIds"
            }
        )
    bootstrap = {
        "lite": True,
        "meta": payload["meta"],
        "chapters": bootstrap_chapters,
        "spotlights": payload["spotlights"],
        "quotes": payload["quotes"],
        "recent": [
            {
                "id": moment["id"],
                "title": moment["title"],
                "date_label": moment["date_label"],
                "story": compact(moment.get("story", "")),
                "cover": moment["cover"],
            }
            for moment in recent_source
        ],
    }
    bootstrap_js = (
        "window.MANBAO_DATA = "
        + json.dumps(bootstrap, ensure_ascii=False, separators=(",", ":"))
        + ";\n"
    )
    bootstrap_js = bootstrap_js.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
    (data_dir / "manbao-bootstrap.js").write_text(bootstrap_js, encoding="utf-8")
    print(json.dumps(payload["meta"], ensure_ascii=False, indent=2))
    print("Full data bytes:", len(js.encode("utf-8")))
    print("Bootstrap bytes:", len(bootstrap_js.encode("utf-8")))


if __name__ == "__main__":
    main()
