import sqlite3, json, os
con = sqlite3.connect("rafoof.db")
cur = con.cursor()
tables = cur.execute("select name from sqlite_master where type='table'").fetchall()
print("tables:", [t[0] for t in tables])
for (name,) in tables:
    cols = cur.execute(f"PRAGMA table_info({name})").fetchall()
    print(name, [c[1] for c in cols])
try:
    rows = cur.execute("select count(*) from books").fetchone()
    print("books rows", rows)
    for r in cur.execute("select id, title, count(*) from books group by id limit 20"):
        print(r)
except Exception as e:
    print("err", e)
