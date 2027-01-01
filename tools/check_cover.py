# 检查 MP3/M4A 里封面的真实情况, 只读不改
import os
from mutagen.id3 import ID3
from mutagen.mp4 import MP4

root = os.path.dirname(os.path.abspath(__file__))
for dirpath, _, files in os.walk(root):
    for name in sorted(files):
        ext = os.path.splitext(name)[1].lower()
        p = os.path.join(dirpath, name)
        if ext == ".mp3":
            try:
                t = ID3(p)
            except Exception as e:
                print(name, "读标签失败", e); continue
            print(name, "ID3版本", t.version)
            for k in ("TIT2","TPE1","TALB"):
                if t.get(k): print("  ", k, str(t.get(k)))
            apics = t.getall("APIC")
            if not apics: print("   无APIC")
            for f in apics:
                print(f"   APIC type={f.type} mime={f.mime} desc={f.desc!r} encoding={f.encoding} 大小={len(f.data)} 头={f.data[:10]!r}")
        elif ext == ".m4a":
            a = MP4(p)
            covr = (a.tags or {}).get("covr") or []
            print(name, "covr数量", len(covr), [len(bytes(c)) for c in covr])
input("按回车退出...")
