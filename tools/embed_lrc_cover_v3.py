# 把同名 .lrc 歌词批量嵌入 MP3 / M4A, 缺封面的自动匹配嵌入 (v3)
# v3 改动 (2027-01-01 Paul 实测): 文件里有坏封面标记(APIC 存在但图片无效/太小/
#   类型不是封面)时 v2 会误判已有封面跳过, iPhone 显示空白; v3 先校验封面
#   图片本身, 无效就删掉重新匹配嵌入
# 用法:
#   1. 先装依赖:  pip install mutagen
#   2. 先备份一份音乐库, 再把本脚本放到音乐文件夹里双击运行
#   3. 递归处理所有子文件夹; 已有歌词/封面的跳过, 不覆盖
#
# v2 改动 (2027-01-01 实测后修正):
#   - 封面改查 iTunes 台湾区 (默认美区会把《青花瓷》配成翻唱版封面, 中国区查不到歌)
#   - 查回的结果必须歌名对得上才嵌, 对不上宁可不嵌, 记进 embed_log.txt
#   - 同专辑封面只查一次 (缓存), 避免几千首逐首联网被限流
#   - 同文件夹有同名 .jpg/.png 或 cover.jpg/folder.jpg 时优先用本地图
#   - FLAC/WAV 等处理不了的格式会计数报告, 不再静默跳过
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

try:
    from mutagen.id3 import ID3, USLT, APIC, ID3NoHeaderError
    from mutagen.mp4 import MP4, MP4Cover
except ImportError:
    print("缺少 mutagen, 请先运行: pip install mutagen")
    input("按回车退出...")
    sys.exit(1)

TIMESTAMP = re.compile(r"\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]")
WORD_TS = re.compile(r"<\d{1,2}:\d{2}(?:[.:]\d{1,3})?>")
META = re.compile(r"^\[(ti|ar|al|by|offset|re|ve|length):.*\]$", re.I)
UNSUPPORTED = {".flac", ".wav", ".ape", ".ogg", ".wma", ".aac", ".mp4", ".aiff"}

_cover_cache = {}   # 查询键 -> (img, mime) 或 None
_img_cache = {}     # 图片URL -> (img, mime)
_last_call = [0.0]


def clean_lrc(path):
    for enc in ("utf-8-sig", "gb18030"):
        try:
            with open(path, encoding=enc) as f:
                lines = f.read().splitlines()
            break
        except (UnicodeDecodeError, LookupError):
            continue
    else:
        return None
    out = []
    for line in lines:
        if META.match(line.strip()):
            continue
        text = WORD_TS.sub("", TIMESTAMP.sub("", line)).strip()
        if text:
            out.append(text)
    return "\n".join(out) if out else None


def norm(s):
    """归一化歌名用于比对: 去空格标点, 去掉 Live/现场版等后缀标记"""
    s = (s or "").lower()
    s = re.sub(r"[（(\[].*?[)）\]]", "", s)
    s = re.sub(r"[\s\-_·・,，.。'’\"“”!！?？:：;；/\\|]+", "", s)
    return s


def _get_json(url):
    # 两次接口调用至少间隔 1 秒, 被限流(403/429)等 60 秒重试一次
    for attempt in range(2):
        wait = 1.0 - (time.time() - _last_call[0])
        if wait > 0:
            time.sleep(wait)
        _last_call[0] = time.time()
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=15) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code in (403, 429) and attempt == 0:
                print("  接口限流, 等 60 秒再继续...")
                time.sleep(60)
                continue
            return None
        except Exception:
            return None
    return None


def _download(art_url):
    if art_url in _img_cache:
        return _img_cache[art_url]
    try:
        req = urllib.request.Request(art_url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=15) as r:
            img = r.read()
    except Exception:
        return None
    if img[:8] == b"\x89PNG\r\n\x1a\n":
        mime = "image/png"
    elif img[:3] == b"\xff\xd8\xff":
        mime = "image/jpeg"
    else:
        return None
    _img_cache[art_url] = (img, mime)
    return img, mime


def _strip_paren(s):
    return re.sub(r"[（(\[].*?[)）\]]", "", s or "").strip()


def _search_cover(artist, name, entity, name_field):
    term = f"{artist} {_strip_paren(name)}".strip()
    url = "https://itunes.apple.com/search?" + urllib.parse.urlencode(
        {"term": term, "media": "music", "entity": entity,
         "limit": 10, "country": "TW"}
    )
    data = _get_json(url)
    if not data:
        return None
    want = norm(name)
    candidates = [r for r in data.get("results") or []
                  if norm(r.get(name_field)) == want and r.get("artworkUrl100")]
    # 优先非 Live 版
    candidates.sort(key=lambda r: "live" in (r.get(name_field) or "").lower()
                    or "現場" in (r.get(name_field) or ""))
    if candidates:
        art = candidates[0]["artworkUrl100"].replace("100x100bb", "600x600bb")
        return _download(art)
    return None


def fetch_cover(artist, title, album):
    """查 iTunes 台湾区, 歌名(或专辑名)对得上才返回封面, 否则 None"""
    if not album and not title:
        return None
    key = ("cover", norm(artist), norm(album), norm(title))
    if key in _cover_cache:
        return _cover_cache[key]
    result = None
    if album:
        result = _search_cover(artist, album, "album", "collectionName")
    if result is None and title:
        result = _search_cover(artist, title, "song", "trackName")
    _cover_cache[key] = result
    return result


def local_cover(dirpath, base):
    for cand in (base + ".jpg", base + ".png", "cover.jpg", "folder.jpg", "cover.png"):
        p = os.path.join(dirpath, cand)
        if os.path.exists(p):
            try:
                with open(p, "rb") as f:
                    img = f.read()
            except OSError:
                continue
            if img[:3] == b"\xff\xd8\xff":
                return img, "image/jpeg"
            if img[:8] == b"\x89PNG\r\n\x1a\n":
                return img, "image/png"
    return None


def parse_filename(base):
    """文件名形如 '歌手 - 歌名' 时拆出歌手歌名, 否则歌名=文件名"""
    parts = re.split(r"\s+-\s+", base, maxsplit=1)
    if len(parts) == 2 and parts[0].strip() and parts[1].strip():
        return parts[0].strip(), parts[1].strip()
    return "", base.strip()


def _valid_img(data):
    return bool(data) and len(data) > 2000 and (
        data[:3] == b"\xff\xd8\xff" or data[:8] == b"\x89PNG\r\n\x1a\n")


def process_mp3(path, dirpath, base, lyrics):
    try:
        tags = ID3(path)
    except ID3NoHeaderError:
        tags = ID3()
    changed, cover_missed = [], False
    if lyrics and not tags.getall("USLT"):
        tags.add(USLT(encoding=3, lang="chi", desc="", text=lyrics))
        changed.append("歌词")
    has_cover = any(f.type == 3 and _valid_img(f.data)
                    for f in tags.getall("APIC"))
    if not has_cover:
        tags.delall("APIC")
        title = str(tags.get("TIT2", "")).strip()
        artist = str(tags.get("TPE1", "")).strip()
        album = str(tags.get("TALB", "")).strip()
        if not title:
            artist, title = parse_filename(base)
        cover = local_cover(dirpath, base) or fetch_cover(artist, title, album)
        if cover:
            img, mime = cover
            tags.add(APIC(encoding=3, mime=mime, type=3, desc="Cover", data=img))
            changed.append("封面")
        else:
            cover_missed = True
    if changed:
        tags.save(path, v2_version=3)
    return changed, cover_missed


def process_m4a(path, dirpath, base, lyrics):
    audio = MP4(path)
    if audio.tags is None:
        audio.add_tags()
    changed, cover_missed = [], False
    if lyrics and not audio.tags.get("\xa9lyr"):
        audio.tags["\xa9lyr"] = [lyrics]
        changed.append("歌词")
    if not any(_valid_img(bytes(c)) for c in audio.tags.get("covr") or []):
        title = (audio.tags.get("\xa9nam") or [""])[0]
        artist = (audio.tags.get("\xa9ART") or [""])[0]
        album = (audio.tags.get("\xa9alb") or [""])[0]
        if not title:
            artist, title = parse_filename(base)
        cover = local_cover(dirpath, base) or fetch_cover(artist, title, album)
        if cover:
            img, mime = cover
            fmt = MP4Cover.FORMAT_PNG if mime == "image/png" else MP4Cover.FORMAT_JPEG
            audio.tags["covr"] = [MP4Cover(img, imageformat=fmt)]
            changed.append("封面")
        else:
            cover_missed = True
    if changed:
        audio.save()
    return changed, cover_missed


def main():
    root = os.path.dirname(os.path.abspath(__file__))
    log_path = os.path.join(root, "embed_log.txt")
    lyric_done = cover_done = fail = total = 0
    unsupported = {}
    missed, failed = [], []
    for dirpath, _, files in os.walk(root):
        for name in files:
            base, ext = os.path.splitext(name)
            ext = ext.lower()
            if ext in UNSUPPORTED:
                unsupported[ext] = unsupported.get(ext, 0) + 1
                continue
            if ext not in (".mp3", ".m4a"):
                continue
            total += 1
            lrc = os.path.join(dirpath, base + ".lrc")
            lyrics = clean_lrc(lrc) if os.path.exists(lrc) else None
            audio_path = os.path.join(dirpath, name)
            try:
                fn = process_mp3 if ext == ".mp3" else process_m4a
                changed, cover_missed = fn(audio_path, dirpath, base, lyrics)
                if "歌词" in changed:
                    lyric_done += 1
                if "封面" in changed:
                    cover_done += 1
                if cover_missed:
                    missed.append(name)
                if changed:
                    print("已嵌入" + "+".join(changed) + ":", name)
            except Exception as e:
                fail += 1
                failed.append(f"{name}: {e}")
                print("失败:", name, e)
            if total % 100 == 0:
                print(f"...已处理 {total} 首")
    print(f"\n完成: 共 {total} 首 MP3/M4A, 嵌入歌词 {lyric_done} 首, "
          f"嵌入封面 {cover_done} 首, 封面没匹配上 {len(missed)} 首, 失败 {fail} 首")
    if unsupported:
        desc = ", ".join(f"{k} {v} 首" for k, v in sorted(unsupported.items()))
        print(f"未处理的其他格式: {desc} (iPhone 音乐也播不了 FLAC, 需要的话再转 ALAC)")
    with open(log_path, "w", encoding="utf-8") as f:
        f.write(f"封面没匹配上 ({len(missed)} 首), 多半是歌名歌手标签不全, 补好标签后重跑即可:\n")
        f.write("\n".join(missed) + "\n\n")
        f.write(f"失败 ({len(failed)} 首):\n")
        f.write("\n".join(failed) + "\n")
    print(f"没匹配上和失败的清单在 {log_path}")
    input("按回车退出...")


if __name__ == "__main__":
    main()
