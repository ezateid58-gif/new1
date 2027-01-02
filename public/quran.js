const surahList = document.querySelector("#surahList");
const surahSearch = document.querySelector("#surahSearch");
const surahTitle = document.querySelector("#surahTitle");
const quranMeta = document.querySelector("#quranMeta");
const ayahList = document.querySelector("#ayahList");
const tafsirSelect = document.querySelector("#tafsirSelect");
const bismillah = document.querySelector("#bismillah");

let surahs = [];
let currentSurah = null;
let loadSequence = 0;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload = await response.json();
  if (payload.code && payload.code !== 200) throw new Error(payload.status || "API error");
  return payload.data;
}

const BISMILLAH_LETTERS = "بسماللهالرحمنالرحيم";

function normalizeDigits(value) {
  return String(value).replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x0660));
}

function stripLeadingBismillah(text) {
  const cleaned = String(text || "").replace(/^\uFEFF/, "").trim();
  let matched = 0;
  let index = 0;

  while (index < cleaned.length && matched < BISMILLAH_LETTERS.length) {
    const char = cleaned[index];
    if (/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\s]/.test(char)) {
      index += 1;
      continue;
    }
    const normalized = char.replace(/[إأآٱ]/g, "ا");
    if (normalized !== BISMILLAH_LETTERS[matched]) {
      return cleaned;
    }
    matched += 1;
    index += 1;
  }

  if (matched !== BISMILLAH_LETTERS.length) return cleaned;
  while (index < cleaned.length && /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\s]/.test(cleaned[index])) {
    index += 1;
  }
  const rest = cleaned.slice(index).trim();
  return rest || cleaned;
}

function renderSurahList(query = "") {
  const normalized = normalizeDigits(query.trim()).toLocaleLowerCase("ar");
  const visible = surahs.filter(surah =>
    !normalized
    || String(surah.number).includes(normalized)
    || surah.name.toLocaleLowerCase("ar").includes(normalized)
    || surah.englishName.toLocaleLowerCase("en").includes(normalized)
  );

  surahList.innerHTML = visible.map(surah => `
    <button class="surah-item ${currentSurah === surah.number ? "active" : ""}" type="button" data-surah="${surah.number}">
      <span class="surah-number">${String(surah.number).padStart(3, "0")}</span>
      <span class="surah-name">${escapeHtml(surah.name)}<small>${surah.revelationType === "Meccan" ? "مكية" : "مدنية"} · ${surah.numberOfAyahs} آية</small></span>
    </button>
  `).join("") || '<p class="surah-empty">لا توجد سورة بهذا الاسم.</p>';
}

async function loadSurah(surahNumber) {
  const sequence = ++loadSequence;
  currentSurah = Number(surahNumber);
  renderSurahList(surahSearch.value);
  ayahList.innerHTML = '<div class="quran-loading">جارٍ تحميل السورة والتفسير…</div>';
  surahTitle.textContent = "جارٍ التحميل…";
  quranMeta.textContent = "";
  bismillah.hidden = true;

  try {
    const [quran, tafsir] = await Promise.all([
      fetchJson(`https://api.alquran.cloud/v1/surah/${surahNumber}/ar`),
      fetchJson(`https://api.alquran.cloud/v1/surah/${surahNumber}/${tafsirSelect.value}`)
    ]);
    if (sequence !== loadSequence) return;

    surahTitle.textContent = quran.name;
    quranMeta.textContent = `${quran.revelationType === "Meccan" ? "مكية" : "مدنية"} · ${quran.numberOfAyahs} آية · ${tafsir.edition.name}`;
    bismillah.hidden = quran.number === 1 || quran.number === 9;

    ayahList.innerHTML = quran.ayahs.map((ayah, index) => {
      const explanation = tafsir.ayahs[index]?.text?.trim();
      let ayahText = String(ayah.text || "").replace(/^\uFEFF/, "").trim();
      if (quran.number !== 1 && quran.number !== 9 && index === 0) {
        ayahText = stripLeadingBismillah(ayahText);
      }
      return `
        <section class="ayah-row" id="ayah-${ayah.numberInSurah}">
          <div class="ayah-text">
            <span>${escapeHtml(ayahText)}</span>
            <b aria-label="رقم الآية">${ayah.numberInSurah}</b>
          </div>
          ${explanation ? `<div class="ayah-tafsir"><span>التفسير</span><p>${escapeHtml(explanation)}</p></div>` : ""}
        </section>`;
    }).join("");

    const listItem = surahList.querySelector(`[data-surah="${surahNumber}"]`);
    listItem?.scrollIntoView({ block: "nearest" });
  } catch (error) {
    if (sequence !== loadSequence) return;
    console.error(error);
    ayahList.innerHTML = '<div class="quran-error">تعذر تحميل السورة والتفسير الآن. حاول مرة أخرى أو اختر تفسيرًا آخر.</div>';
  }
}

surahSearch.addEventListener("input", () => renderSurahList(surahSearch.value));
surahList.addEventListener("click", event => {
  const button = event.target.closest("[data-surah]");
  if (button) loadSurah(button.dataset.surah);
});
tafsirSelect.addEventListener("change", () => {
  if (currentSurah) loadSurah(currentSurah);
});

async function init() {
  try {
    const data = await fetchJson("https://api.alquran.cloud/v1/meta");
    surahs = data.surahs.references;
    renderSurahList();
    const params = new URLSearchParams(window.location.search);
    const initial = Number(params.get("surah"));
    loadSurah(initial >= 1 && initial <= 114 ? initial : 1);
  } catch (error) {
    console.error(error);
    surahList.innerHTML = '<p class="surah-empty">تعذر تحميل فهرس السور.</p>';
  }
}

init();
