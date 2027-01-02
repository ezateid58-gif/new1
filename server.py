from pathlib import Path
import os
import re
import sqlite3

from flask import Flask, jsonify, request, send_from_directory, session, redirect
from werkzeug.security import generate_password_hash, check_password_hash

BASE_DIR = Path(__file__).resolve().parent
PUBLIC_DIR = BASE_DIR / "public"
DB_PATH = BASE_DIR / "rafoof.db"
app = Flask(__name__)
app.secret_key = os.environ.get("SESSION_SECRET") or os.urandom(32)
app.config.update(
    MAX_CONTENT_LENGTH=64 * 1024,
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=os.environ.get("FLASK_ENV") == "production",
)


def db():
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def load_catalog():
    catalog_path = PUBLIC_DIR / "books.json"
    if not catalog_path.exists():
        return []
    import json
    return json.loads(catalog_path.read_text(encoding="utf-8"))


def initialize_database():
    connection = db()
    connection.executescript(
        """
        CREATE TABLE IF NOT EXISTS books (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            author TEXT NOT NULL,
            category TEXT NOT NULL,
            tone TEXT NOT NULL,
            label TEXT,
            description TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS chapters (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            book_id TEXT NOT NULL,
            position INTEGER NOT NULL,
            title TEXT NOT NULL,
            paragraphs TEXT NOT NULL,
            FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS favorites (
            reader_id INTEGER NOT NULL,
            book_id TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (reader_id, book_id),
            FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS reading_progress (
            reader_id INTEGER NOT NULL,
            book_id TEXT NOT NULL,
            chapter_index INTEGER NOT NULL,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (reader_id, book_id),
            FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS contact_messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL,
            topic TEXT NOT NULL,
            message TEXT NOT NULL,
            submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        """
    )

    if connection.execute("SELECT COUNT(*) FROM books").fetchone()[0] == 0:
        seed_books(connection)

    connection.commit()
    connection.close()


def seed_books(connection):
    seed = [
        ("window", "ما وراء النافذة", "ليلى منصور", "قصص قصيرة", "rose", "الأكثر قراءة",
         "حكايات عن التفاصيل الصغيرة التي تغيّر يومًا عاديًا إلى ذكرى لا تُنسى.",
         [
             ("النافذة الزرقاء", ["في آخر الشارع، كان هناك بيت بواجهة بيضاء ونافذة زرقاء لا تُفتح أبدًا. مررت به كل صباح في طريقي إلى المخبز، وكنت أظن أن وراءها غرفة مهجورة لا أكثر.",
                                  "في يوم ممطر، لمحت ستارة تتحرك. توقفت، لا بدافع الفضول وحده، بل لأن النافذة بدت كأنها تلوّح لي. وحين اقتربت، وجدت ورقة صغيرة عالقة في الشق: «إن كنت تمرّ من هنا كل يوم، اترك لي حكاية».",
                                  "لم أعرف من كتبها. لكنني في الصباح التالي تركت سطرًا عن قطةٍ وجدت طريقها إلى البيت. وبعده سطرًا آخر عن رائحة الخبز. صارت النافذة موعدًا لا أراه، لكنه يجعل الطريق أقصر."]),
             ("رسائل الصباح", ["تركت لها حكاية عن الرجل الذي يزرع النعناع في علب الصفيح، وعن طفلةٍ تضحك كلما قفزت فوق بركة ماء. لم تكن حكايات عظيمة؛ كانت فقط أشياء تستحق أن تُقال.",
                               "ذات صباح، وجدت جوابًا بخط مائل: «أعرف بائع النعناع. إنه أبي». عندها فهمت أن الحكاية لا تحتاج إلى نهاية مدهشة كي تضيء يومًا كاملًا."]),
             ("الطريق الأقصر", ["بعد أسابيع، انفتح الباب. وقفت خلفه امرأة مسنة تحمل كوبين من الشاي. قالت إنها كانت تجمع الحكايات منذ رحيل زوجها، وإن نافذتها الزرقاء صارت دفترًا يتنفس.",
                                "ضحكنا على المصادفة، ثم مشينا معًا إلى المخبز. كان الطريق نفسه، لكنه لم يعد طريقًا عابرًا. أحيانًا لا نحتاج أن نذهب بعيدًا؛ يكفي أن نرى ما وراء النافذة."])
         ]),
        ("morning", "ضوء الصباح", "آدم ناصر", "تأملات", "sage", "اختيار المحرر",
         "تأملات قصيرة في العادات الهادئة، والبدايات التي لا تحتاج إلى ضجيج.",
         [
             ("قبل أن يبدأ النهار", ["للفجر صوت لا يشبه الأصوات. ليس صمتًا كاملًا، ولا ضجيجًا؛ هو مساحة بين الاثنين، كأن العالم يأخذ نفسًا عميقًا قبل أن يفتح عينيه.",
                                     "أجلس قرب النافذة وأترك هاتفي بعيدًا. كوب الشاي يبرد قليلًا، والسماء تغيّر لونها ببطء. لا يحدث شيء مهم، ومع ذلك أشعر أن شيئًا في داخلي عاد إلى مكانه.",
                                     "ربما لا نحتاج إلى خطة جديدة كل صباح. يكفي أن نبدأه ونحن حاضرون، وأن نلاحظ كيف يصل الضوء إلى حافة الطاولة."]),
             ("عادة صغيرة", ["اخترت أن أمشي عشر دقائق بلا وجهة. في البداية حسبتها مضيعة للوقت؛ ثم صرت ألاحظ شجرة الليمون عند الزاوية، والباب الذي يطل منه صوت مذياع قديم.",
                             "العادات الصغيرة لا تطلب منا أن نصبح أشخاصًا آخرين. إنها تذكّرنا بالشخص الذي كنّاه قبل أن نستعجل كثيرًا."]),
             ("مساحة للهدوء", ["لم تختفِ المهام، ولم يصبح العالم أقل ازدحامًا. لكنني تعلمت أن أترك في يومي مساحة لا أملؤها بشيء.",
                               "هناك تعود الأفكار إلى حجمها الطبيعي. ويصبح الصباح وعدًا بسيطًا: اليوم ليس مطالبًا بأن يكون مثاليًا، يكفي أن يكون يومًا نعيشه بوعي."])
         ]),
        ("sea", "طريق إلى البحر", "مريم عادل", "رحلات", "blue", "جديد",
         "رحلة هادئة من مدينة مزدحمة إلى قرية تعرف كيف تصغي إلى الموج.",
         [
             ("المحطة الأخيرة", ["انتهى الطريق عند محطة صغيرة لا تظهر على الخرائط الكبيرة. نزلت بحقيبتي، وكان الهواء يحمل رائحة الملح حتى قبل أن أرى البحر.",
                                 "سألت سائق الحافلة عن الطريق إلى الشاطئ. أشار بيده إلى ممر ضيق وقال: «امشِ خلف صوت الموج، لن تضلّ»."]),
             ("بيت النوافذ المفتوحة", ["في القرية، كانت النوافذ مفتوحة كأن البيوت تتبادل الأخبار. دلّتني امرأة على غرفة صغيرة تطل على السطح.",
                                      "في المساء جلست عند العتبة. لم يكن البحر هادئًا تمامًا، لكنه لم يطلب مني تفسيرًا."]),
             ("ما يحمله الموج", ["مشيت على الشاطئ قبل الشروق. ترك الموج خطوطًا رفيعة على الرمل، ثم محاها برفق، كأنه يقول إن بعض الأشياء لا تحتاج أن تبقى كي تكون حقيقية.",
                                "عدت إلى المدينة بعد أيام ومعي صدفة صغيرة، لكن ما بقي فعلًا كان الإحساس بأن الطريق إلى الهدوء قد يبدأ من خطوة واحدة."])
         ]),
        ("garden", "حديقة في الشرفة", "سارة يوسف", "حياة يومية", "green", None,
         "حكاية لطيفة عن الجيران، ونبتة ريحان جمعت حكايات بناية كاملة.",
         [
             ("أصيص الريحان", ["بدأت الحكاية بأصيص صغير وضعته أمينة على الشرفة. لم يكن لديها خبرة بالزراعة، لكنها كانت تسقيه كل مساء وتحدثه عن يومها.",
                               "في الطابق المقابل، لاحظ سامي النبتة. صار يترك لها كيس بذور على حافة الدرج، ثم انضمت إليه جارة في الطابق الثالث."]),
             ("الجيران", ["صار لكل شرفة نبتة، ولكل نبتة حكاية. تبادل الجيران الأواني والنصائح، واكتشفوا أنهم عاشوا سنوات في المبنى نفسه دون أن يعرفوا أسماء بعضهم.",
                          "حين أزهرت أول زهرة، اجتمعوا في الفناء. لم تكن الحديقة كبيرة، لكنها كانت كافية لتجمعهم."]),
             ("أشياء تنمو", ["كبر الريحان، وكبرت معه أحاديث قصيرة عند المصعد وصباحات تبدأ بتحية. فهمت أمينة أن ما زرعته لم يكن نبتة فقط.",
                             "بعض الأشياء تنمو حين نمنحها قليلًا من الوقت، وبعضها ينمو حين نتشارك العناية به."])
         ]),
        ("letters", "رسائل لم تُرسل", "نور حمدي", "خواطر", "plum", None,
         "كلمات نكتبها لأنفسنا، لا لتصل إلى أحد، بل لنفهم ما نشعر به.",
         [
             ("إلى نفسي القديمة", ["أكتب إليك من مكان لم نكن نعرفه. لم أصل إلى كل ما تمنيت، لكنني تعلمت أن الطريق لا يقاس بعدد الأبواب التي فُتحت.",
                                   "أعرف أنك كنت تخافين أن تتأخري. أريد أن أقول لك إن بعض الأشياء تصل في موعدها حين نكف عن مطاردتها."]),
             ("إلى صديقة بعيدة", ["لا أعرف إن كنت ستقرئين هذه الرسالة. أتذكر ضحكتك في الممر، وطريقتك في تسمية الغيوم بأسماء المدن.",
                                  "المسافة لا تمحو الأشياء الطيبة؛ إنها فقط تجعلنا نراها من زاوية أخرى."]),
             ("إلى الغد", ["لا أطلب منك أن تحمل لي إجابات جاهزة. يكفيني أن تترك نافذة صغيرة للدهشة.",
                           "سأصل إليك خطوة خطوة، ومعي ما تعلمته من الأيام التي ظننت أنني لن أعبرها."])
         ]),
        ("stars", "دفتر النجوم", "ياسين فؤاد", "يافعون", "night", None,
         "رحلة فتى يكتشف أن السماء أقرب حين نتشارك النظر إليها.",
         [
             ("الخريطة القديمة", ["وجدت سلمى خريطة مرسومة على ظهر دفتر جدها. لم تكن خريطة لمدينة، بل نقاطًا صغيرة تصل بينها خطوط.",
                                  "في تلك الليلة، صعدت إلى السطح ومعها مصباح ودفتر فارغ. لم تعرف أسماء النجوم، لكنها بدأت ترسم ما تراه."]),
             ("رفيق السطح", ["انضم إليها جارها عادل، وكان يحمل منظارًا صغيرًا ورثه عن أبيه. اختلفا حول شكل مجموعة من النجوم، ثم اكتشفا أنهما ينظران إلى السماء نفسها بطريقتين.",
                             "كتبا ملاحظاتهما معًا. صار الدفتر أكبر، وصارت ليالي السطح موعدًا ينتظره أطفال البناية."]),
             ("سماء للجميع", ["في نهاية الصيف، أقاموا ليلة لمراقبة النجوم. أحضر كل طفل شيئًا: بطانية أو عصيرًا أو حكاية.",
                              "أدركت سلمى أن السماء لا تصبح أقرب بالمنظار وحده؛ أحيانًا يكفي أن نرفع رؤوسنا معًا."])
         ])
    ]

    import json

    for book_id, title, author, category, tone, label, description, chapters in seed:
        connection.execute(
            "INSERT INTO books (id, title, author, category, tone, label, description) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (book_id, title, author, category, tone, label, description),
        )
        for position, (chapter_title, paragraphs) in enumerate(chapters):
            connection.execute(
                "INSERT INTO chapters (book_id, position, title, paragraphs) VALUES (?, ?, ?, ?)",
                (book_id, position, chapter_title, json.dumps(paragraphs, ensure_ascii=False)),
            )


def serialize_book(row, include_chapters=False):
    import json

    book = dict(row)
    if include_chapters:
        connection = db()
        chapters = connection.execute(
            "SELECT position, title, paragraphs FROM chapters WHERE book_id = ? ORDER BY position",
            (book["id"],),
        ).fetchall()
        connection.close()
        book["chapters"] = [
            {"title": chapter["title"], "paragraphs": json.loads(chapter["paragraphs"])}
            for chapter in chapters
        ]
    return book


def validated_contact(data):
    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    topic = str(data.get("topic", "")).strip()
    message = str(data.get("message", "")).strip()
    allowed_topics = {"اقتراح كتاب", "استفسار", "مشكلة تقنية", "أخرى"}
    if (
        not 2 <= len(name) <= 100
        or len(email) > 254
        or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email)
        or topic not in allowed_topics
        or not 10 <= len(message) <= 3000
    ):
        return None
    return name, email, topic, message


def save_contact_message(values):
    connection = db()
    connection.execute(
        "INSERT INTO contact_messages (name, email, topic, message) VALUES (?, ?, ?, ?)",
        values,
    )
    connection.commit()
    connection.close()


@app.route("/", methods=["GET", "POST"])
def index():
    if request.method == "POST":
        if request.form.get("bot-field", "").strip():
            return redirect("/thank-you", code=303)

        values = validated_contact(request.form)
        if values is None:
            return jsonify({"error": "يرجى مراجعة بيانات نموذج التواصل"}), 400
        save_contact_message(values)
        return redirect("/thank-you", code=303)

    return send_from_directory(PUBLIC_DIR, "index.html")


@app.route("/api/contact", methods=["POST"])
def submit_contact():
    data = request.get_json(silent=True) or {}
    if str(data.get("bot-field", "")).strip():
        return jsonify({"ok": True})
    values = validated_contact(data)
    if values is None:
        return jsonify({"error": "يرجى مراجعة بيانات نموذج التواصل"}), 400
    save_contact_message(values)
    return jsonify({"ok": True}), 201


@app.route("/quran")
def quran_page():
    return send_from_directory(PUBLIC_DIR, "quran.html")


@app.route("/hadith")
def hadith_page():
    return send_from_directory(PUBLIC_DIR, "hadith.html")


@app.route("/adhkar")
def adhkar_page():
    return send_from_directory(PUBLIC_DIR, "adhkar.html")


@app.route("/adhkar-morning")
def adhkar_morning_page():
    return send_from_directory(PUBLIC_DIR, "adhkar-morning.html")


@app.route("/adhkar-evening")
def adhkar_evening_page():
    return send_from_directory(PUBLIC_DIR, "adhkar-evening.html")


@app.route("/adhkar-prayer")
def adhkar_prayer_page():
    return send_from_directory(PUBLIC_DIR, "adhkar-prayer.html")


@app.route("/adhkar-sleep")
def adhkar_sleep_page():
    return send_from_directory(PUBLIC_DIR, "adhkar-sleep.html")


@app.route("/adhkar-waking")
def adhkar_waking_page():
    return send_from_directory(PUBLIC_DIR, "adhkar-waking.html")


@app.route("/adhkar-daily")
def adhkar_daily_page():
    return send_from_directory(PUBLIC_DIR, "adhkar-daily.html")


@app.route("/tasbih")
def tasbih_page():
    return send_from_directory(PUBLIC_DIR, "tasbih.html")


@app.route("/privacy")
def privacy_page():
    return send_from_directory(PUBLIC_DIR, "privacy.html")


@app.route("/terms")
def terms_page():
    return send_from_directory(PUBLIC_DIR, "terms.html")


@app.route("/admin")
def admin_page():
    return send_from_directory(PUBLIC_DIR, "admin.html")


@app.route("/forgot-password")
def forgot_password_page():
    return send_from_directory(PUBLIC_DIR, "forgot-password.html")


@app.route("/reset-password")
def reset_password_page():
    return send_from_directory(PUBLIC_DIR, "reset-password.html")


@app.route("/<path:filename>")
def static_file(filename):
    if filename == "quran":
        return send_from_directory(PUBLIC_DIR, "quran.html")
    if filename == "hadith":
        return send_from_directory(PUBLIC_DIR, "hadith.html")
    return send_from_directory(PUBLIC_DIR, filename)


@app.errorhandler(404)
def not_found(_error):
    return send_from_directory(PUBLIC_DIR, "404.html"), 404


@app.after_request
def set_security_headers(response):
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault(
        "Content-Security-Policy",
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' "
        "https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; "
        "img-src 'self' data:; connect-src 'self' https://api.alquran.cloud https://cdn.jsdelivr.net; form-action 'self'; base-uri 'self'; "
        "object-src 'none'; frame-ancestors 'none'",
    )
    if app.config["SESSION_COOKIE_SECURE"]:
        response.headers.setdefault(
            "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
        )
    return response


@app.route("/login")
def login_page():
    return send_from_directory(PUBLIC_DIR, "login.html")


@app.route("/thank-you")
def contact_thank_you():
    return send_from_directory(PUBLIC_DIR, "thank-you.html")


@app.route("/api/auth/register", methods=["POST"])
def register():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))
    if not 2 <= len(name) <= 100:
        return jsonify({"error": "الاسم مطلوب"}), 400
    if len(email) > 254 or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        return jsonify({"error": "البريد الإلكتروني غير صالح"}), 400
    if not 8 <= len(password) <= 128:
        return jsonify({"error": "كلمة المرور يجب أن تكون بين 8 و128 حرفًا"}), 400

    connection = db()
    if connection.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone():
        connection.close()
        return jsonify({"error": "هذا البريد مسجل بالفعل"}), 409
    cursor = connection.execute(
        "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
        (name, email, generate_password_hash(password)),
    )
    connection.commit()
    user_id = cursor.lastrowid
    connection.close()
    session["user_id"] = user_id
    session["user_name"] = name
    return jsonify({"ok": True, "name": name})


@app.route("/api/auth/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))
    connection = db()
    user = connection.execute(
        "SELECT id, name, password_hash FROM users WHERE email = ?", (email,)
    ).fetchone()
    connection.close()
    if user is None or not check_password_hash(user["password_hash"], password):
        return jsonify({"error": "البريد الإلكتروني أو كلمة المرور غير صحيحة"}), 401
    session["user_id"] = user["id"]
    session["user_name"] = user["name"]
    return jsonify({"ok": True, "name": user["name"]})


@app.route("/api/auth/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"ok": True})


@app.route("/api/auth/me")
def current_user():
    if "user_id" not in session:
        return jsonify({"authenticated": False})
    return jsonify({
        "authenticated": True,
        "name": session.get("user_name"),
        "id": session.get("user_id"),
    })


@app.route("/api/books")
def get_books():
    result = []
    for book in load_catalog():
        result.append({**book, "chapter_count": book.get("chapter_count") or len(book.get("chapters", []))})
    return jsonify(result)


@app.route("/api/books/<book_id>")
def get_book(book_id):
    book = next((item for item in load_catalog() if item["id"] == book_id), None)
    if book is None:
        return jsonify({"error": "Book not found"}), 404
    return jsonify(book)


@app.route("/api/preferences")
def get_preferences():
    reader_id = session.get("user_id")
    if reader_id is None:
        return jsonify({"favorites": [], "progress": {}})
    connection = db()
    favorites = [
        row["book_id"]
        for row in connection.execute(
            "SELECT book_id FROM favorites WHERE reader_id = ?", (reader_id,)
        ).fetchall()
    ]
    progress = {
        row["book_id"]: row["chapter_index"]
        for row in connection.execute(
            "SELECT book_id, chapter_index FROM reading_progress WHERE reader_id = ?", (reader_id,)
        ).fetchall()
    }
    connection.close()
    return jsonify({"favorites": favorites, "progress": progress})


@app.route("/api/favorites", methods=["POST"])
def set_favorite():
    reader_id = session.get("user_id")
    if reader_id is None:
        return jsonify({"error": "يجب تسجيل الدخول أولًا"}), 401
    data = request.get_json(silent=True) or {}
    book_id = data.get("book_id")
    favorite = bool(data.get("favorite"))
    if not book_id:
        return jsonify({"error": "book_id is required"}), 400

    connection = db()
    if favorite:
        connection.execute(
            "INSERT OR IGNORE INTO favorites (reader_id, book_id) VALUES (?, ?)",
            (reader_id, book_id),
        )
    else:
        connection.execute(
            "DELETE FROM favorites WHERE reader_id = ? AND book_id = ?",
            (reader_id, book_id),
        )
    connection.commit()
    connection.close()
    return jsonify({"ok": True})


@app.route("/api/progress", methods=["POST"])
def set_progress():
    reader_id = session.get("user_id")
    if reader_id is None:
        return jsonify({"error": "يجب تسجيل الدخول أولًا"}), 401
    data = request.get_json(silent=True) or {}
    book_id = data.get("book_id")
    chapter_index = data.get("chapter_index")
    if not book_id or not isinstance(chapter_index, int) or chapter_index < 0:
        return jsonify({"error": "Valid book_id and chapter_index are required"}), 400

    book = next((item for item in load_catalog() if item["id"] == book_id), None)
    if book is None:
        return jsonify({"error": "Book not found"}), 404
    max_chapters = book.get("chapter_count") or len(book.get("chapters", []))
    if chapter_index >= max_chapters:
        return jsonify({"error": "Invalid chapter_index"}), 400
    connection = db()
    connection.execute(
        """
        INSERT INTO reading_progress (reader_id, book_id, chapter_index)
        VALUES (?, ?, ?)
        ON CONFLICT(reader_id, book_id)
        DO UPDATE SET chapter_index = excluded.chapter_index, updated_at = CURRENT_TIMESTAMP
        """,
        (reader_id, book_id, chapter_index),
    )
    connection.commit()
    connection.close()
    return jsonify({"ok": True})


initialize_database()

if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=int(os.environ.get("PORT", "4173")),
        debug=os.environ.get("FLASK_DEBUG") == "1",
    )
