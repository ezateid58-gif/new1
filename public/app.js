let books = [];
const state = {
  category: "الكل",
  query: "",
  currentBook: null,
  currentChapter: 0,
  fontSize: 19,
  readerDark: false,
  favorites: [],
  progress: {}
};

const bookGrid = document.querySelector("#bookGrid");
const searchInput = document.querySelector("#searchInput");
const readerDialog = document.querySelector("#readerDialog");

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function sourceLink(book) {
  const sourceUrl = book.source_url;
  if (typeof sourceUrl !== "string" || !sourceUrl.startsWith("https://ar.wikisource.org/wiki/")) return "";
  return `<a class="source-link" href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer">مصدر النص · ويكي مصدر</a>`;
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
    alert("تعذر إرسال الرسالة الآن. حاولي مرة أخرى.");
  }
});

async function loadLibrary() {
  try {
    const [loadedBooks, preferences, auth] = await Promise.all([
      api("/api/books"),
      api("/api/preferences"),
      api("/api/auth/me")
    ]);
    books = loadedBooks;
    state.favorites = preferences.favorites || [];
    state.progress = preferences.progress || {};
    updateAccount(auth);
  } catch (error) {
    console.error(error);
  }
  renderCategories();
  renderBooks();
  renderContinueCard();
}

function getCategories() {
  return ["الكل", ...new Set(books.map(book => book.category))];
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
        <span class="cover-brand">رَفوف</span>
        ${book.label ? `<span class="cover-label">${escapeHtml(book.label)}</span>` : ""}
      </div>
      <div class="book-details">
        <div class="book-byline"><h3>${escapeHtml(book.title)}</h3><span>${escapeHtml(book.author)}</span></div>
        <p>${escapeHtml(book.description)}</p>
        ${sourceLink(book)}
        <div class="book-card-bottom">
          <span class="chapter-count">${book.chapter_count || 0} فصول <i>·</i> قراءة قصيرة</span>
          <button class="read-button" type="button" data-read="${escapeHtml(book.id)}">${savedProgress ? "أكمل القراءة" : "اقرأ الآن"} <span aria-hidden="true">←</span></button>
        </div>
      </div>
    </article>`;
}

function getVisibleBooks() {
  const query = state.query.trim().toLocaleLowerCase("ar");
  return books.filter(book => {
    const matchesCategory = state.category === "الكل" || book.category === state.category;
    const searchable = `${book.title} ${book.author} ${book.category} ${book.description}`.toLocaleLowerCase("ar");
    return matchesCategory && searchable.includes(query);
  });
}

function renderBooks() {
  const visible = getVisibleBooks();
  bookGrid.innerHTML = visible.map(bookCard).join("");
  document.querySelector("#bookCount").textContent = `${visible.length} ${visible.length === 1 ? "كتاب" : "كتب"}`;
  document.querySelector("#emptyState").hidden = visible.length > 0;
  bookGrid.hidden = visible.length === 0;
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

  api(`/api/books/${bookId}`).then(bookDetail => {
    const safeIndex = Math.min(chapterIndex, bookDetail.chapters.length - 1);
    const chapter = bookDetail.chapters[safeIndex];
    section.hidden = false;
    document.querySelector("#continueCard").innerHTML = `
      <button class="continue-card" type="button" data-read="${escapeHtml(book.id)}">
        <span class="continue-cover cover-${escapeHtml(book.tone)}"><b>${escapeHtml(book.title)}</b><small>رَفوف</small></span>
        <span class="continue-info"><small>تابع القراءة</small><strong>${escapeHtml(book.title)}</strong><span>${escapeHtml(chapter.title)} · الفصل ${safeIndex + 1} من ${bookDetail.chapters.length}</span><span class="continue-progress"><i style="width:${Math.round(((safeIndex + 1) / bookDetail.chapters.length) * 100)}%"></i></span></span>
        <span class="continue-arrow" aria-hidden="true">←</span>
      </button>`;
  }).catch(() => {
    section.hidden = true;
  });
}

async function updateReader() {
  const book = state.currentBook;
  if (!book) return;
  const chapter = book.chapters[state.currentChapter];
  document.querySelector("#readerBookTitle").textContent = book.title;
  document.querySelector("#readerChapterTitle").textContent = book.author;
  document.querySelector("#pageMeta").textContent = `${book.category}  /  ${book.author}`;
  document.querySelector("#pageTitle").textContent = chapter.title;
  const source = sourceLink(book);
  document.querySelector("#readerContent").innerHTML = `${chapter.paragraphs.map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join("")}${source ? `<p class="reader-source">${source}</p>` : ""}`;
  document.querySelector("#readerContent").style.fontSize = `${state.fontSize}px`;
  document.querySelector("#chapterList").innerHTML = book.chapters.map((item, index) => `
    <button class="toc-item ${index === state.currentChapter ? "current" : ""}" type="button" data-chapter="${index}"><span>${String(index + 1).padStart(2, "0")}</span>${escapeHtml(item.title)}</button>
  `).join("");
  document.querySelector("#chapterPosition").textContent = `${state.currentChapter + 1} / ${book.chapters.length}`;
  document.querySelector("#previousChapter").disabled = state.currentChapter === 0;
  document.querySelector("#nextChapter").disabled = state.currentChapter === book.chapters.length - 1;
  const progress = Math.round(((state.currentChapter + 1) / book.chapters.length) * 100);
  document.querySelector("#progressBar").style.width = `${progress}%`;
  document.querySelector("#progressText").textContent = `${progress}%`;
  if (state.authenticated) {
    state.progress[book.id] = state.currentChapter;
    renderContinueCard();
    try {
      await api("/api/progress", {
        method: "POST",
        body: JSON.stringify({ book_id: book.id, chapter_index: state.currentChapter })
      });
    } catch (error) {
      console.error(error);
    }
  }
}

async function openBook(bookId) {
  try {
    const book = await api(`/api/books/${bookId}`);
    state.currentBook = book;
    state.currentChapter = Math.min(state.progress[bookId] || 0, book.chapters.length - 1);
    await updateReader();
    readerDialog.showModal();
  } catch (error) {
    console.error(error);
  }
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
  if (event.key === "/" && !readerDialog.open && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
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
    if (error.message.includes("401")) window.location.href = "/login";
    console.error(error);
  }
});

document.querySelector("#continueCard").addEventListener("click", event => {
  const button = event.target.closest("[data-read]");
  if (button) openBook(button.dataset.read);
});

document.querySelector("#clearFilters").addEventListener("click", () => {
  state.category = "الكل";
  state.query = "";
  searchInput.value = "";
  renderCategories();
  renderBooks();
});

document.querySelector("#closeReader").addEventListener("click", () => readerDialog.close());
readerDialog.addEventListener("click", event => {
  if (event.target === readerDialog) readerDialog.close();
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
  updateReader();
});

document.querySelector("#fontUp").addEventListener("click", () => {
  state.fontSize = Math.min(26, state.fontSize + 1);
  updateReader();
});

document.querySelector("#readerTheme").addEventListener("click", () => {
  state.readerDark = !state.readerDark;
  document.body.classList.toggle("reader-dark", state.readerDark);
});

document.querySelector("#themeToggle").addEventListener("click", () => {
  document.body.classList.toggle("dark");
});

loadLibrary();
