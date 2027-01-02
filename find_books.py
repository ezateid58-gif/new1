import os, json, sys

roots = ["D:\\", "D:\\rafoof-cloudflare-upload-clone"]
hits = []
for root in roots:
    for dirpath, dirnames, filenames in os.walk(root):
        # limit depth and skip huge dirs
        depth = dirpath[len(root):].count(os.sep)
        if depth > 4:
            dirnames[:] = []
            continue
        for fn in filenames:
            low = fn.lower()
            if not (low.endswith(".json") or low.endswith(".txt") or low.endswith(".md")):
                continue
            p = os.path.join(dirpath, fn)
            try:
                if os.path.getsize(p) > 30_000_000:
                    continue
                with open(p, encoding="utf-8", errors="ignore") as f:
                    data = f.read()
            except Exception:
                continue
            if '"full_text"' in data and '"chapters"' in data:
                hits.append((p, len(data)))
for p, n in hits[:100]:
    print(p, n)
print("total", len(hits))
