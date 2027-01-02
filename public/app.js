let books = [];
const state = {
  category: "الكل",
  query: "",
  currentBook: null,
  currentChapter: 0,
  fontSize: 19,
  readerDark: false,
  favorites: [],
  progress: {},
  loadFailed: false,
  continueSequence: 0
};

const bookGrid = document.querySelector("#bookGrid");
const searchInput = document.querySelector("#searchInput");
const readerDialog = document.querySelector("#readerDialog");

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function formatBookCount(count) {
  if (count === 0) return "لا توجد كتب";
  if (count === 1) return "كتاب واحد";
  if (count === 2) return "كتابان";
  if (count >= 3 && count <= 10) return `${count} كتب`;
  return `${count} كتابًا`;
}

function formatChapterCount(count) {
  if (count === 1) return "فصل واحد";
  if (count === 2) return "فصلان";
  if (count >= 3 && count <= 10) return `${count} فصول`;
  return `${count} فصلًا`;
}

function sourceLink(book) {
  const sourceUrl = book.source_url;
  if (typeof sourceUrl !== "string" || !sourceUrl.startsWith("https://ar.wikisource.org/wiki/")) return "";
  const label = book.full_text ? "مصدر النص الكامل · ويكي مصدر العربية" : "مصدر النص · ويكي مصدر";
  return `<a class="source-link" href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
}

function sourceAttribution(book) {
  const link = sourceLink(book);
  if (!link) return "";
  const parts = [link];
  if (book.license) parts.push(`<span>${escapeHtml(book.license)}</span>`);
  if (book.source_rev) parts.push(`<span>رقم المراجعة: ${escapeHtml(book.source_rev)}</span>`);
  return parts.join(" · ");
}

async function api(path, options) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  if (!response.ok) throw new Error(`API request failed: ${response.status}`);
  return response.json();
}

function updateAccount(auth) {
  state.authenticated = Boolean(auth.authenticated);
  const accountButton = document.querySelector("#accountButton");
  if (!accountButton) return;
  if (auth.authenticated) {
    accountButton.href = "#";
    accountButton.querySelector("span").textContent = auth.name;
    accountButton.setAttribute("aria-label", `تسجيل خروج ${auth.name}`);
    accountButton.dataset.loggedIn = "true";
  } else {
    accountButton.href = "/login";
    accountButton.querySelector("span").textContent = "دخول";
    accountButton.setAttribute("aria-label", "تسجيل الدخول");
    delete accountButton.dataset.loggedIn;
  }
}

document.querySelector("#accountButton").addEventListener("click", async event => {
  const button = event.currentTarget;
  if (button.dataset.loggedIn !== "true") return;
  event.preventDefault();
  try {
    await api("/api/auth/logout", { method: "POST" });
    window.location.reload();
  } catch (error) {
    if (error.message.includes("401")) window.location.href = "/login";
    console.error(error);
  }
});

document.querySelector("#contactForm").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const submitButton = form.querySelector('button[type="submit"]');
  const originalText = submitButton.firstChild.textContent;
  const payload = Object.fromEntries(new FormData(form).entries());
  submitButton.disabled = true;
  submitButton.firstChild.textContent = "جارٍ الإرسال ";
  try {
    await api("/api/contact", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    window.location.href = "/thank-you";
  } catch (error) {
    console.error(error);
    submitButton.disabled = false;
    submitButton.firstChild.textContent = originalText;
    alert("تعذر إرسال الرسالة الآن. حاول مرة أخرى.");
  }
});

async function fetchFallbackBooks() {
  const response = await fetch("/books.json");
  if (!response.ok) throw new Error(`Fallback books failed: ${response.status}`);
  const data = await response.json();
  return data.map(({ chapters, ...book }) => ({
    ...book,
    chapters,
    chapter_count: Array.isArray(chapters) ? chapters.length : 0
  }));
}

async function loadLibrary() {
  state.loadFailed = false;
  const [booksResult, prefsResult, authResult] = await Promise.allSettled([
    api("/api/books"),
    api("/api/preferences"),
    api("/api/auth/me")
  ]);

  if (booksResult.status === "fulfilled" && Array.isArray(booksResult.value)) {
    books = booksResult.value;
  } else {
    console.error(booksResult.reason);
    try {
      books = await fetchFallbackBooks();
    } catch (fallbackError) {
      console.error(fallbackError);
      books = [];
      state.loadFailed = true;
    }
  }

  if (prefsResult.status === "fulfilled" && prefsResult.value) {
    state.favorites = prefsResult.value.favorites || [];
    state.progress = prefsResult.value.progress || {};
  }

  if (authResult.status === "fulfilled" && authResult.value) {
    updateAccount(authResult.value);
  } else {
    updateAccount({ authenticated: false });
  }

  renderCategories();
  renderBooks();
  renderContinueCard();
}

function getCategories() {
  const hasFullText = books.some(book => book.full_text === true);
  return [
    "الكل",
    ...(hasFullText ? ["كتب كاملة"] : []),
    ...new Set(books.map(book => book.category))
  ];
}

function renderCategories() {
  document.querySelector("#categories").innerHTML = getCategories().map(category => `
    <button class="category-chip ${category === state.category ? "selected" : ""}" type="button" data-category="${escapeHtml(category)}">${escapeHtml(category)}</button>
  `).join("");
}

function bookCard(book) {
  const favorite = state.favorites.includes(book.id);
  const savedProgress = Object.prototype.hasOwnProperty.call(state.progress, book.id);
  return `
    <article class="book-card">
      <div class="book-cover cover-${escapeHtml(book.tone)}">
        <button class="favorite-button ${favorite ? "is-favorite" : ""}" type="button" data-favorite="${escapeHtml(book.id)}" aria-label="${favorite ? "إزالة من" : "إضافة إلى"} المفضلة">${favorite ? "♥" : "♡"}</button>
        <div class="cover-decoration" aria-hidden="true"></div>
        <span class="cover-category">${escapeHtml(book.category)}</span>
        <h3>${escapeHtml(book.title)}</h3>
        <span class="cover-author">${escapeHtml(book.author)}</span>
        <span class="cover-brand">بَسملة</span>
        ${book.label ? `<span class="cover-label">${escapeHtml(book.label)}</span>` : ""}
      </div>
      <div class="book-details">
        <div class="book-byline"><h3>${escapeHtml(book.title)}</h3><span>${escapeHtml(book.author)}</span></div>
        <p>${escapeHtml(book.description)}</p>
        ${sourceLink(book)}
        <div class="book-card-bottom">
          <span class="chapter-count">${formatChapterCount(book.chapter_count || 0)} <i>·</i> ${book.full_text ? "نص كامل" : "بطاقة تعريفية"}</span>
          <button class="read-button" type="button" data-read="${escapeHtml(book.id)}">${savedProgress ? "أكمل القراءة" : "اقرأ الآن"} <span aria-hidden="true">←</span></button>
        </div>
      </div>
    </article>`;
}

function getVisibleBooks() {
  const query = state.query.trim().toLocaleLowerCase("ar");
  return books.filter(book => {
    const matchesCategory = state.category === "الكل"
      || (state.category === "كتب كاملة" && book.full_text === true)
      || book.category === state.category;
    const searchable = `${book.title} ${book.author} ${book.category} ${book.description}`.toLocaleLowerCase("ar");
    return matchesCategory && searchable.includes(query);
  });
}

function renderBooks() {
  const visible = getVisibleBooks();
  const emptyState = document.querySelector("#emptyState");
  bookGrid.innerHTML = visible.map(bookCard).join("");
  document.querySelector("#bookCount").textContent = formatBookCount(visible.length);
  emptyState.hidden = visible.length > 0;
  bookGrid.hidden = visible.length === 0;
  if (state.loadFailed && !visible.length) {
    emptyState.querySelector("h3").textContent = "تعذر تحميل الكتب الآن";
    emptyState.querySelector("p").textContent = "تحقق من الاتصال ثم أعد تحميل الصفحة.";
    document.querySelector("#clearFilters").textContent = "إعادة المحاولة";
  } else {
    emptyState.querySelector("h3").textContent = "لم نعثر على كتاب بهذا الاسم";
    emptyState.querySelector("p").textContent = "جرّب البحث بكلمة أخرى أو اختر تصنيفًا مختلفًا.";
    document.querySelector("#clearFilters").textContent = "عرض كل الكتب";
  }
}

async function fetchBookDetail(bookId) {
  const summary = books.find(item => item.id === bookId);
  if (summary?.full_text_url && summary.full_text_url.startsWith("/books/")) {
    try {
      const response = await fetch(summary.full_text_url);
      if (response.ok) return await response.json();
    } catch (error) {
      console.error(error);
    }
  }
  try {
    return await api(`/api/books/${encodeURIComponent(bookId)}`);
  } catch (error) {
    if (summary && Array.isArray(summary.chapters)) return summary;
    throw error;
  }
}

function renderContinueCard() {
  const section = document.querySelector("#continueSection");
  const entries = Object.entries(state.progress);
  if (!entries.length) {
    section.hidden = true;
    return;
  }

  const [bookId, chapterIndex] = entries[entries.length - 1];
  const book = books.find(item => item.id === bookId);
  if (!book) {
    section.hidden = true;
    return;
  }

  const sequence = ++state.continueSequence;
  fetchBookDetail(bookId).then(bookDetail => {
    if (sequence !== state.continueSequence) return;
    if (!Array.isArray(bookDetail.chapters) || !bookDetail.chapters.length) {
      section.hidden = true;
      return;
    }
    const safeIndex = Math.min(Math.max(chapterIndex, 0), bookDetail.chapters.length - 1);
    const chapter = bookDetail.chapters[safeIndex];
    section.hidden = false;
    document.querySelector("#continueCard").innerHTML = `
      <button class="continue-card" type="button" data-read="${escapeHtml(book.id)}">
        <span class="continue-cover cover-${escapeHtml(book.tone)}"><b>${escapeHtml(book.title)}</b><small>بَسملة</small></span>
        <span class="continue-info"><small>تابع القراءة</small><strong>${escapeHtml(book.title)}</strong><span>${escapeHtml(chapter.title)} · الفصل ${safeIndex + 1} من ${bookDetail.chapters.length}</span><span class="continue-progress"><i style="width:${Math.round(((safeIndex + 1) / bookDetail.chapters.length) * 100)}%"></i></span></span>
        <span class="continue-arrow" aria-hidden="true">←</span>
      </button>`;
  }).catch(() => {
    if (sequence === state.continueSequence) section.hidden = true;
  });
}

function applyReaderFontSize() {
  document.querySelector("#readerContent").style.fontSize = `${state.fontSize}px`;
}

async function saveProgress(bookId, chapterIndex) {
  if (!state.authenticated) return;
  try {
    await api("/api/progress", {
      method: "POST",
      body: JSON.stringify({ book_id: bookId, chapter_index: chapterIndex })
    });
  } catch (error) {
    console.error(error);
  }
}

function syncReaderUrl() {
  if (!state.currentBook || !Array.isArray(state.currentBook.chapters)) return;
  const url = new URL(window.location.href);
  url.searchParams.set("book", state.currentBook.id);
  url.searchParams.set("chapter", String(state.currentChapter));
  history.replaceState(null, "", url);
}

function clearReaderUrl() {
  const url = new URL(window.location.href);
  url.searchParams.delete("book");
  url.searchParams.delete("chapter");
  history.replaceState(null, "", url);
}

function updateReader({ persist = true } = {}) {
  const book = state.currentBook;
  if (!book || !Array.isArray(book.chapters) || !book.chapters.length) return;
  syncReaderUrl();
  const chapter = book.chapters[state.currentChapter];
  document.querySelector("#readerBookTitle").textContent = book.title;
  document.querySelector("#readerChapterTitle").textContent = book.author;
  document.querySelector("#pageMeta").textContent = `${book.category}  /  ${book.author}`;
  document.querySelector("#pageTitle").textContent = chapter.title;
  const attribution = sourceAttribution(book);
  document.querySelector("#readerContent").innerHTML = `${chapter.paragraphs.map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join("")}${attribution ? `<p class="reader-source">${attribution}</p>` : ""}`;
  applyReaderFontSize();
  document.querySelector("#chapterList").innerHTML = book.chapters.map((item, index) => `
    <button class="toc-item ${index === state.currentChapter ? "current" : ""}" type="button" data-chapter="${index}"><span>${String(index + 1).padStart(2, "0")}</span>${escapeHtml(item.title)}</button>
  `).join("");
  document.querySelector("#chapterPosition").textContent = `${state.currentChapter + 1} / ${book.chapters.length}`;
  document.querySelector("#previousChapter").disabled = state.currentChapter === 0;
  document.querySelector("#nextChapter").disabled = state.currentChapter === book.chapters.length - 1;
  const progress = Math.round(((state.currentChapter + 1) / book.chapters.length) * 100);
  document.querySelector("#progressBar").style.width = `${progress}%`;
  document.querySelector("#progressText").textContent = `${progress}%`;
  if (persist && state.authenticated) {
    state.progress[book.id] = state.currentChapter;
    renderContinueCard();
    saveProgress(book.id, state.currentChapter);
  }
}

async function openBook(bookId, chapterIndex = null) {
  try {
    const book = await fetchBookDetail(bookId);
    if (!Array.isArray(book.chapters) || !book.chapters.length) return;
    state.currentBook = book;
    if (Number.isInteger(chapterIndex)) {
      state.currentChapter = Math.min(Math.max(chapterIndex, 0), book.chapters.length - 1);
    } else {
      state.currentChapter = Math.min(Math.max(state.progress[bookId] || 0, 0), book.chapters.length - 1);
    }
    updateReader();
    readerDialog.showModal();
  } catch (error) {
    console.error(error);
  }
}

function restoreReaderFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const bookId = params.get("book");
  if (!bookId) return;
  const chapter = Number(params.get("chapter"));
  openBook(bookId, Number.isFinite(chapter) ? chapter : 0);
}

document.querySelector("#categories").addEventListener("click", event => {
  const button = event.target.closest("[data-category]");
  if (!button) return;
  state.category = button.dataset.category;
  renderCategories();
  renderBooks();
});

searchInput.addEventListener("input", () => {
  state.query = searchInput.value;
  renderBooks();
});

document.querySelector("#mobileSearch").addEventListener("click", () => {
  searchInput.closest(".header-search").classList.toggle("search-open");
  if (searchInput.closest(".header-search").classList.contains("search-open")) searchInput.focus();
});

document.addEventListener("keydown", event => {
  const active = document.activeElement;
  if (event.key === "/" && !readerDialog.open && !["INPUT", "TEXTAREA", "SELECT"].includes(active?.tagName) && !active?.isContentEditable) {
    event.preventDefault();
    const searchWrap = searchInput.closest(".header-search");
    if (window.innerWidth <= 640 && searchWrap) searchWrap.classList.add("search-open");
    searchInput.focus();
  }
});

bookGrid.addEventListener("click", async event => {
  const readButton = event.target.closest("[data-read]");
  if (readButton) {
    openBook(readButton.dataset.read);
    return;
  }
  const favoriteButton = event.target.closest("[data-favorite]");
  if (!favoriteButton) return;
  if (!state.authenticated) {
    window.location.href = "/login";
    return;
  }
  const bookId = favoriteButton.dataset.favorite;
  const previousFavorites = [...state.favorites];
  const favorite = !state.favorites.includes(bookId);
  if (favorite) state.favorites.push(bookId);
  else state.favorites = state.favorites.filter(id => id !== bookId);
  renderBooks();
  try {
    await api("/api/favorites", {
      method: "POST",
      body: JSON.stringify({ book_id: bookId, favorite })
    });
  } catch (error) {
    state.favorites = previousFavorites;
    renderBooks();
    if (error.message.includes("401")) window.location.href = "/login";
    console.error(error);
  }
});

document.querySelector("#continueCard").addEventListener("click", event => {
  const button = event.target.closest("[data-read]");
  if (button) openBook(button.dataset.read);
});

document.querySelectorAll('a[href="#continueSection"]').forEach(link => {
  link.addEventListener("click", event => {
    const section = document.querySelector("#continueSection");
    if (section && section.hidden) {
      event.preventDefault();
      document.querySelector("#library")?.scrollIntoView({ behavior: "smooth" });
    }
  });
});

document.querySelector("#clearFilters").addEventListener("click", () => {
  if (state.loadFailed) {
loadLibrary().then(() => {
  restoreReaderFromUrl();
});
    return;
  }
  state.category = "الكل";
  state.query = "";
  searchInput.value = "";
  renderCategories();
  renderBooks();
});

function closeReader() {
  readerDialog.close();
}

document.querySelector("#closeReader").addEventListener("click", closeReader);
readerDialog.addEventListener("click", event => {
  if (event.target === readerDialog) closeReader();
});
readerDialog.addEventListener("close", () => {
  clearReaderUrl();
});

document.querySelector("#chapterList").addEventListener("click", event => {
  const button = event.target.closest("[data-chapter]");
  if (!button) return;
  state.currentChapter = Number(button.dataset.chapter);
  updateReader();
});

document.querySelector("#previousChapter").addEventListener("click", () => {
  if (state.currentChapter > 0) {
    state.currentChapter -= 1;
    updateReader();
  }
});

document.querySelector("#nextChapter").addEventListener("click", () => {
  if (state.currentBook && state.currentChapter < state.currentBook.chapters.length - 1) {
    state.currentChapter += 1;
    updateReader();
  }
});

document.querySelector("#fontDown").addEventListener("click", () => {
  state.fontSize = Math.max(16, state.fontSize - 1);
  applyReaderFontSize();
});

document.querySelector("#fontUp").addEventListener("click", () => {
  state.fontSize = Math.min(26, state.fontSize + 1);
  applyReaderFontSize();
});

document.querySelector("#readerTheme").addEventListener("click", () => {
  state.readerDark = !state.readerDark;
  document.body.classList.toggle("reader-dark", state.readerDark);
});

loadLibrary();
