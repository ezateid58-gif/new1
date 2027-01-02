let adminToken = "";
let knownBooks = [];

const adminLogin = document.querySelector("#adminLogin");
const adminDashboard = document.querySelector("#adminDashboard");
const loginMessage = document.querySelector("#adminLoginMessage");
const adminMessage = document.querySelector("#adminMessage");
const bookJson = document.querySelector("#bookJson");

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function setNotice(element, text, success = false) {
  element.textContent = text;
  element.classList.toggle("success", success);
}

async function adminApi(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      Authorization: `Bearer ${adminToken}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers
    }
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "تعذر تنفيذ الطلب.");
  return data;
}

function renderBooks() {
  document.querySelector("#bookList").innerHTML = knownBooks.map(book => `
    <article class="admin-entry">
      <h3>${escapeHtml(book.title)}</h3>
      <div class="admin-entry-meta"><span>${escapeHtml(book.author)}</span><span>·</span><span>${escapeHtml(book.category)}</span><span>·</span><span>${Array.isArray(book.chapters) ? book.chapters.length : 0} فصول</span></div>
      <div class="admin-actions">
        <button class="admin-secondary" type="button" data-edit-book="${escapeHtml(book.id)}">تعديل JSON</button>
        <button class="admin-secondary" type="button" data-toggle-book="${escapeHtml(book.id)}" data-active="${book.is_active}">${book.is_active ? "إخفاء الكتاب" : "إظهار الكتاب"}</button>
      </div>
    </article>
  `).join("") || "<p>لا توجد كتب.</p>";
}

function renderMessages(messages) {
  document.querySelector("#messageList").innerHTML = messages.map(message => `
    <article class="admin-entry">
      <h3>${escapeHtml(message.topic)}</h3>
      <div class="admin-entry-meta"><span>${escapeHtml(message.name)}</span><span>·</span><a href="mailto:${encodeURIComponent(message.email)}">${escapeHtml(message.email)}</a><span>·</span><time>${escapeHtml(message.submitted_at)}</time></div>
      <p>${escapeHtml(message.message)}</p>
      <div class="admin-actions">
        <span class="admin-status ${message.status === "new" ? "is-new" : ""}">${message.status === "new" ? "جديدة" : "مقروءة"}</span>
        <button class="admin-secondary" type="button" data-toggle-message="${message.id}" data-read="${message.status === "read"}">${message.status === "read" ? "إعادة كجديدة" : "تمييز كمقروءة"}</button>
      </div>
    </article>
  `).join("") || "<p>لا توجد رسائل حتى الآن.</p>";
}

async function refreshBooks() {
  knownBooks = await adminApi("/api/admin/books");
  renderBooks();
}

async function refreshMessages() {
  renderMessages(await adminApi("/api/admin/messages"));
}

async function loadDashboard() {
  setNotice(adminMessage, "");
  try {
    await Promise.all([refreshBooks(), refreshMessages()]);
    adminLogin.hidden = true;
    adminDashboard.hidden = false;
  } catch (error) {
    setNotice(loginMessage, error.message);
    adminToken = "";
  }
}

document.querySelector("#adminLoginForm").addEventListener("submit", async event => {
  event.preventDefault();
  const tokenInput = document.querySelector("#adminToken");
  adminToken = tokenInput.value;
  tokenInput.value = "";
  loginMessage.textContent = "جارٍ التحقق...";
  await loadDashboard();
});

document.querySelector("#adminLogout").addEventListener("click", () => {
  adminToken = "";
  knownBooks = [];
  adminDashboard.hidden = true;
  adminLogin.hidden = false;
  document.querySelector("#bookList").replaceChildren();
  document.querySelector("#messageList").replaceChildren();
  setNotice(loginMessage, "تم إنهاء جلسة لوحة الإدارة.", true);
});

document.querySelector("#refreshBooks").addEventListener("click", async () => {
  try {
    await refreshBooks();
    setNotice(adminMessage, "تم تحديث قائمة الكتب.", true);
  } catch (error) {
    setNotice(adminMessage, error.message);
  }
});

document.querySelector("#refreshMessages").addEventListener("click", async () => {
  try {
    await refreshMessages();
    setNotice(adminMessage, "تم تحديث الرسائل.", true);
  } catch (error) {
    setNotice(adminMessage, error.message);
  }
});

document.querySelector("#bookForm").addEventListener("submit", async event => {
  event.preventDefault();
  try {
    const book = JSON.parse(bookJson.value);
    const result = await adminApi("/api/admin/books", {
      method: "POST",
      body: JSON.stringify(book)
    });
    await refreshBooks();
    setNotice(adminMessage, `تم حفظ «${book.title}».`, true);
    bookJson.value = "";
  } catch (error) {
    setNotice(adminMessage, error instanceof SyntaxError ? "JSON غير صالح؛ راجعي الأقواس والفواصل." : error.message);
  }
});

document.querySelector("#clearBookForm").addEventListener("click", () => {
  bookJson.value = JSON.stringify({
    id: "new-book",
    title: "عنوان الكتاب",
    author: "اسم الكاتب",
    category: "تصنيف",
    tone: "sage",
    description: "وصف قصير",
    chapters: [{ title: "الفصل الأول", paragraphs: ["نص الفقرة."] }]
  }, null, 2);
});

document.querySelector("#bookList").addEventListener("click", async event => {
  const editButton = event.target.closest("[data-edit-book]");
  const toggleButton = event.target.closest("[data-toggle-book]");
  if (editButton) {
    const book = knownBooks.find(item => item.id === editButton.dataset.editBook);
    if (book) {
      const { is_active: _isActive, ...bookData } = book;
      bookJson.value = JSON.stringify(bookData, null, 2);
      bookJson.focus();
    }
    return;
  }
  if (!toggleButton) return;
  const active = toggleButton.dataset.active === "true";
  if (active && !window.confirm("سيختفي الكتاب من المكتبة العامة. يمكنك إظهاره مرة أخرى من لوحة الإدارة. متابعة؟")) return;
  try {
    await adminApi(`/api/admin/books/${encodeURIComponent(toggleButton.dataset.toggleBook)}`, {
      method: "PATCH",
      body: JSON.stringify({ active: !active })
    });
    await refreshBooks();
    setNotice(adminMessage, active ? "تم إخفاء الكتاب من المكتبة." : "تم إظهار الكتاب.", true);
  } catch (error) {
    setNotice(adminMessage, error.message);
  }
});

document.querySelector("#messageList").addEventListener("click", async event => {
  const button = event.target.closest("[data-toggle-message]");
  if (!button) return;
  try {
    await adminApi(`/api/admin/messages/${button.dataset.toggleMessage}`, {
      method: "PATCH",
      body: JSON.stringify({ read: button.dataset.read !== "true" })
    });
    await refreshMessages();
    setNotice(adminMessage, "تم تحديث حالة الرسالة.", true);
  } catch (error) {
    setNotice(adminMessage, error.message);
  }
});
