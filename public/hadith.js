const hadithList = document.querySelector("#hadithList");
const hadithStatus = document.querySelector("#hadithStatus");
const hadithPagination = document.querySelector("#hadithPagination");
const hadithSearch = document.querySelector("#hadithSearch");
const hadithTotal = document.querySelector("#hadithTotal");
const collectionTabs = [...document.querySelectorAll(".collection-tab")];

const PAGE_SIZE = 20;
const collections = {
  bukhari: {
    title: "صحيح البخاري",
    url: "https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/ara-bukhari.min.json"
  },
  muslim: {
    title: "صحيح مسلم",
    url: "https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/ara-muslim.min.json"
  }
};

let edition = "bukhari";
let hadiths = [];
let currentPage = 1;
let loadSequence = 0;
let searchTimer = null;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function getHadithNumber(hadith) {
  if (hadith.arabicnumber) return hadith.arabicnumber;
  if (hadith.hadithnumber) return hadith.hadithnumber;
  if (hadith.reference?.hadith) return hadith.reference.hadith;
  return "-";
}

function normalizeDigits(value) {
  return String(value).replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x0660));
}

function getVisibleHadiths() {
  const query = hadithSearch.value.trim().toLocaleLowerCase("ar");
  if (!query) return hadiths;
  const digitQuery = normalizeDigits(query);
  return hadiths.filter(hadith => {
    const text = String(hadith.text || "").toLocaleLowerCase("ar");
    const number = String(getHadithNumber(hadith));
    const altNumber = String(hadith.hadithnumber || "");
    return text.includes(query) || number === digitQuery || altNumber === digitQuery;
  });
}

function renderPagination(total) {
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (pageCount === 1) {
    hadithPagination.innerHTML = "";
    return;
  }

  let start = Math.max(1, currentPage - 3);
  let end = Math.min(pageCount, start + 7);
  start = Math.max(1, end - 7);
  const parts = [];

  parts.push(`<button class="hadith-page-button" type="button" data-page="${currentPage - 1}" ${currentPage === 1 ? "disabled" : ""}>السابق</button>`);
  for (let page = start; page <= end; page += 1) {
    parts.push(`<button class="hadith-page-button ${page === currentPage ? "active" : ""}" type="button" data-page="${page}" ${page === currentPage ? 'aria-current="page"' : ""}>${page}</button>`);
  }
  parts.push(`<button class="hadith-page-button" type="button" data-page="${currentPage + 1}" ${currentPage === pageCount ? "disabled" : ""}>التالي</button>`);
  hadithPagination.innerHTML = parts.join("");
}

function renderHadiths() {
  const visible = getVisibleHadiths();
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  currentPage = Math.min(currentPage, pageCount);
  const start = (currentPage - 1) * PAGE_SIZE;
  const pageItems = visible.slice(start, start + PAGE_SIZE);

  hadithStatus.textContent = visible.length
    ? `عرض ${start + 1}–${Math.min(start + PAGE_SIZE, visible.length)} من ${visible.length} حديثًا`
    : "لا توجد أحاديث مطابقة للبحث.";

  hadithList.innerHTML = pageItems.length
    ? pageItems.map(hadith => `
      <article class="hadith-card">
        <div class="hadith-card-heading">
          <span>${escapeHtml(collections[edition].title)}</span>
          <b>حديث رقم ${escapeHtml(getHadithNumber(hadith))}</b>
        </div>
        <p class="hadith-text">${escapeHtml(hadith.text || "")}</p>
      </article>
    `).join("")
    : '<div class="hadith-empty">جرّب كلمة أخرى أو رقمًا مختلفًا.</div>';

  renderPagination(visible.length);
}

async function loadEdition(nextEdition) {
  const sequence = ++loadSequence;
  edition = nextEdition;
  currentPage = 1;
  hadithSearch.value = "";
  hadithList.innerHTML = "";
  hadithPagination.innerHTML = "";
  hadithStatus.textContent = `جارٍ تحميل ${collections[edition].title}…`;
  hadithTotal.textContent = "جارٍ العدّ…";

  collectionTabs.forEach(tab => {
    const active = tab.dataset.edition === edition;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", active ? "true" : "false");
  });

  try {
    const response = await fetch(collections[edition].url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (sequence !== loadSequence) return;

    hadiths = (data.hadiths || []).filter(hadith =>
      typeof hadith.text === "string" && hadith.text.trim().length > 0
    );
    hadithTotal.textContent = `${hadiths.length.toLocaleString("ar-EG")} حديثًا`;
    renderHadiths();
  } catch (error) {
    if (sequence !== loadSequence) return;
    console.error(error);
    hadiths = [];
    hadithTotal.textContent = "تعذر التحميل";
    hadithStatus.textContent = "تعذر تحميل مجموعة الأحاديث حاليًا.";
  }
}

collectionTabs.forEach(tab => {
  tab.addEventListener("click", () => loadEdition(tab.dataset.edition));
});

hadithSearch.addEventListener("input", () => {
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => {
    currentPage = 1;
    renderHadiths();
  }, 180);
});

hadithPagination.addEventListener("click", event => {
  const button = event.target.closest("[data-page]");
  if (!button || button.disabled) return;
  currentPage = Number(button.dataset.page);
  renderHadiths();
  document.querySelector(".hadith-page")?.scrollIntoView({ block: "start" });
});

loadEdition("bukhari");
