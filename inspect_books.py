import json, glob, os
d = json.load(open("public/books.json", encoding="utf-8"))
print("books.json count", len(d))
for b in d:
    ch = b.get("chapters")
    print(b["id"], "chapters", len(ch) if ch else 0, "full_text", b.get("full_text"), "url", b.get("full_text_url"))
print("---- book files ----")
for f in sorted(glob.glob("public/books/*.json")):
    x = json.load(open(f, encoding="utf-8"))
    ch = x.get("chapters")
    print(os.path.basename(f), "chapters", len(ch) if ch else 0, "full_text", x.get("full_text"), "url", x.get("full_text_url"))
