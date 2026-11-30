#!/usr/bin/env python3
"""Собирает публичные данные Telegram-каналов ZenDev в data/telegram.json.

Запускается GitHub Action'ом по расписанию (.github/workflows/telegram.yml).
Берёт только то, что Telegram сам показывает всем на t.me/<канал> и t.me/s/<канал>:
число подписчиков и последние посты. Никаких токенов и API-ключей не нужно.
Только стандартная библиотека Python.
"""

import html
import json
import os
import re
import sys
import urllib.request
from datetime import datetime, timezone

CHANNELS = ["zen_gd", "dreadshot_game", "zen_gmdv"]
POSTS_PER_CHANNEL = 3
EXCERPT_LEN = 180
OUT = os.path.join(os.path.dirname(__file__), "..", "data", "telegram.json")
UA = "Mozilla/5.0 (compatible; zendev-site-bot/1.0; +https://zendev.site)"
# Белый список адресов. Сайт проверяет то же самое, но лишнее лучше вообще не сохранять.
POST_URL = re.compile(r"^https://t\.me/(zen_gd|dreadshot_game|zen_gmdv)/\d{1,9}$")
IMG_URL = re.compile(r"^https://cdn\d{0,2}\.(telesco\.pe|telegram-cdn\.org)/file/[A-Za-z0-9_\-./]+$")


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "en"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "replace")


def strip_tags(fragment):
    fragment = re.sub(r"<br\s*/?>", "\n", fragment)
    fragment = re.sub(r"<[^>]+>", "", fragment)
    text = html.unescape(fragment)
    text = re.sub(r"[ \t ]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def excerpt(text):
    one_line = re.sub(r"\s+", " ", text).strip()
    if len(one_line) <= EXCERPT_LEN:
        return one_line
    cut = one_line[:EXCERPT_LEN].rsplit(" ", 1)[0]
    return cut.rstrip(" ,.;:—-") + "…"


def to_int(s):
    digits = re.sub(r"[^\d]", "", s)
    return int(digits) if digits else None


def parse_subscribers(page):
    # t.me/<канал>: <div class="tgme_page_extra">2 048 subscribers</div>
    m = re.search(r'tgme_page_extra">\s*([\d\s ,.]+)\s*subscriber', page)
    return to_int(m.group(1)) if m else None


def parse_title(page):
    m = re.search(r'<meta property="og:title" content="([^"]*)"', page)
    return html.unescape(m.group(1)).strip() if m else None


def parse_posts(page, channel):
    posts = []
    blocks = page.split('class="tgme_widget_message_wrap')[1:]
    for block in blocks:
        post = re.search(r'data-post="([^"]+)"', block)
        if not post or re.search(r'class="tgme_widget_message[^"]*service_message', block):
            continue  # «Channel created», закрепы и прочие служебные сообщения
        # основной текст поста (не текст цитаты из ответа: у неё класс js-message_reply_text)
        text_m = re.search(
            r'<div class="tgme_widget_message_text js-message_text"[^>]*>(.*?)</div>', block, re.S
        )
        text = strip_tags(text_m.group(1)) if text_m else ""
        photo_m = re.search(
            r'tgme_widget_message_(?:photo_wrap|video_thumb)[^>]*?background-image:url\(\'([^\']+)\'\)',
            block,
        )
        date_m = re.search(r'<time datetime="([^"]+)"', block)
        if not text and not photo_m:
            continue  # служебные сообщения, опросы, стикеры
        url = "https://t.me/" + post.group(1)
        if not POST_URL.match(url) or not url.startswith(f"https://t.me/{channel}/"):
            continue  # ссылка не на свой канал или странного вида
        image = photo_m.group(1) if photo_m else None
        if image and not IMG_URL.match(image):
            image = None
        posts.append(
            {
                "url": url,
                "text": excerpt(text),
                "image": image,
                "date": date_m.group(1) if date_m else None,
            }
        )
    posts.reverse()  # на странице старые сверху, нам нужны свежие первыми
    return posts[:POSTS_PER_CHANNEL]


def main():
    try:
        with open(OUT, encoding="utf-8") as f:
            previous = json.load(f)
    except (OSError, ValueError):
        previous = {}

    result = {"updated": datetime.now(timezone.utc).replace(microsecond=0).isoformat(), "channels": {}}
    failures = 0
    for ch in CHANNELS:
        old = previous.get("channels", {}).get(ch, {})
        entry = {"username": ch}
        try:
            info = get(f"https://t.me/{ch}")
            entry["title"] = parse_title(info) or old.get("title")
            entry["subscribers"] = parse_subscribers(info) or old.get("subscribers")
        except Exception as e:  # сеть или разметка поменялась: оставляем прошлые данные
            print(f"[{ch}] info failed: {e}", file=sys.stderr)
            entry["title"] = old.get("title")
            entry["subscribers"] = old.get("subscribers")
            failures += 1
        try:
            entry["posts"] = parse_posts(get(f"https://t.me/s/{ch}"), ch)
        except Exception as e:
            print(f"[{ch}] posts failed: {e}", file=sys.stderr)
            entry["posts"] = old.get("posts", [])
            failures += 1
        result["channels"][ch] = entry
        print(f"[{ch}] subscribers={entry['subscribers']} posts={len(entry['posts'])}")

    if failures == len(CHANNELS) * 2:
        print("Everything failed, keeping the old file", file=sys.stderr)
        return 1

    # если, кроме времени обновления, ничего не поменялось, файл не трогаем: не будет лишних коммитов
    def strip_time(d):
        return {k: v for k, v in d.items() if k != "updated"}

    if previous and strip_time(previous) == strip_time(result):
        print("No changes")
        return 0

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print("Written", OUT)
    return 0


if __name__ == "__main__":
    sys.exit(main())
