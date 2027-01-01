const surahList = document.querySelector('#surahList');
const surahSearch = document.querySelector('#surahSearch');
const surahTitle = document.querySelector('#surahTitle');
const quranMeta = document.querySelector('#quranMeta');
const ayahList = document.querySelector('#ayahList');
const tafsirSelect = document.querySelector('#tafsirSelect');
const bismillah = document.querySelector('#bismillah');
let surahs = [];
let currentSurah = null;
let loadSequence = 0;
function escapeHtml(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const payload = await response.json();
  if (payload.code && payload.code !== 200) throw new Error(payload.status || 'API error');
  return payload.data;
}
function renderSurahList(query) {
  const normalized = (query || '').trim().toLocaleLowerCase('ar');
  const visible = surahs.filter(function(surah) {
    return !normalized || String(surah.number).includes(normalized) || surah.name.toLocaleLowerCase('ar').includes(normalized) || surah.englishName.toLocaleLowerCase('en').includes(normalized);
  });
  surahList.innerHTML = visible.map(function(surah) {
    const marker = surah.revelationType === 'Meccan' ? 'مكية' : 'مدنية';
    const active = currentSurah === surah.number ? ' active' : '';
    return '<button class="surah-item' + active + '" type="button" data-surah="' + surah.number + '"><span class="surah-number">' + String(surah.number).padStart(3, '0') + '</span><span class="surah-name">' + escapeHtml(surah.name) + '<small>' + marker + ' · ' + surah.numberOfAyahs + ' آية</small></span></button>';
  }).join('') || '<p class="surah-empty">لا توجد سورة بهذا الاسم.</p>';
}
async function loadSurah(number) {
  const sequence = ++loadSequence;
  currentSurah = Number(number);
  renderSurahList(surahSearch.value);
  ayahList.innerHTML = '<div class="quran-loading">جارٍ تحميل السورة والتفسير…</div>';
  surahTitle.textContent = 'جارٍ التحميل…';
  quranMeta.textContent = '';
  bismillah.hidden = true;
  try {
    const quranUrl = 'https://api.alquran.cloud/v1/surah/' + number + '/ar';
    const tafsirUrl = 'https://api.alquran.cloud/v1/surah/' + number + '/' + tafsirSelect.value;
    const results = await Promise.all([fetchJson(quranUrl), fetchJson(tafsirUrl)]);
    const quran = results[0];
    const tafsir = results[1];
    if (sequence !== loadSequence) return;
    surahTitle.textContent = quran.name;
    const marker = quran.revelationType === 'Meccan' ? 'مكية' : 'مدنية';
    quranMeta.textContent = marker + ' · ' + quran.numberOfAyahs + ' آية · ' + tafsir.edition.name;
    bismillah.hidden = quran.number === 1 || quran.number === 9;
    ayahList.innerHTML = quran.ayahs.map(function(ayah, index) {
      const explanation = tafsir.ayahs[index] && tafsir.ayahs[index].text ? tafsir.ayahs[index].text.trim() : '';
      let html = '<section class="ayah-row" id="ayah-' + ayah.numberInSurah + '"><div class="ayah-text"><span>' + escapeHtml(ayah.text.trim()) + '</span><b aria-label="رقم الآية">' + ayah.numberInSurah + '</b></div>';
      if (explanation) html += '<div class="ayah-tafsir"><span>التفسير</span><p>' + escapeHtml(explanation) + '</p></div>';
      return html + '</section>';
    }).join('');
  } catch (error) {
    if (sequence !== loadSequence) return;
    console.error(error);
    ayahList.innerHTML = '<div class="quran-error">تعذر تحميل السورة والتفسير الآن. حاولي مرة أخرى أو اختاري تفسيرًا آخر.</div>';
  }
}
surahSearch.addEventListener('input', function() { renderSurahList(surahSearch.value); });
surahList.addEventListener('click', function(event) { const button = event.target.closest('[data-surah]'); if (button) loadSurah(button.dataset.surah); });
tafsirSelect.addEventListener('change', function() { if (currentSurah) loadSurah(currentSurah); });
async function init() {
  try {
    const data = await fetchJson('https://api.alquran.cloud/v1/meta');
    surahs = data.surahs.references;
    renderSurahList('');
    const initial = Number(new URLSearchParams(location.search).get('surah'));
    loadSurah(initial >= 1 && initial <= 114 ? initial : 1);
  } catch (error) {
    console.error(error);
    surahList.innerHTML = '<p class="surah-empty">تعذر تحميل فهرس السور.</p>';
  }
}
init();
