import json
d = json.load(open("public/books.json", encoding="utf-8"))
incomplete = [b for b in d if b.get("full_text") is not True]
complete = [b for b in d if b.get("full_text") is True]
print("COMPLETE", len(complete))
for b in complete:
    print("-", b["id"], "|", b["title"], "| chapters:", b.get("chapter_count"))
print("INCOMPLETE", len(incomplete))
for b in incomplete:
    print("-", b["id"], "|", b["title"], "| chapters:", len(b.get("chapters") or []))
