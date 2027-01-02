import json, time, urllib.parse, urllib.request, sys

UA = "rafoof-library/1.0 (educational project; contact: none)"
title = sys.argv[1] if len(sys.argv) > 1 else "القواعد الفقهية"
params = {
    "action": "query",
    "format": "json",
    "prop": "extracts",
    "explaintext": "1",
    "redirects": "1",
    "titles": title,
}
url = "https://ar.wikisource.org/w/api.php?" + urllib.parse.urlencode(params)
req = urllib.request.Request(url, headers={"User-Agent": UA})
with urllib.request.urlopen(req, timeout=60) as r:
    data = json.load(r)
pages = data.get("query", {}).get("pages", {})
for pid, p in pages.items():
    print(pid, p.get("title"), len(p.get("extract", "")))
    print(p.get("extract", "")[:500])
