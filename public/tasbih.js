(function () {
  const STORAGE_KEY = "rafoof_tasbih_v1";
  const PRESETS = [
    "سبحان الله",
    "الحمد لله",
    "الله أكبر",
    "لا إله إلا الله",
    "سبحان الله وبحمده",
    "لا حول ولا قوة إلا بالله",
    "أستغفر الله العظيم",
    "اللهم صلِّ وسلم على نبينا محمد"
  ];
  const TARGETS = [33, 99, 100, 0];

  function todayKey() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, character => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function readState() {
    const today = todayKey();
    const defaults = {
      phrase: PRESETS[0],
      target: 33,
      count: 0,
      rounds: 0,
      todayDate: today,
      todayTotal: 0,
      allTimeTotal: 0,
      lastTime: ""
    };
    try {
      const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "null");
      if (!raw || typeof raw !== "object") return defaults;
      const merged = { ...defaults, ...raw };
      if (merged.todayDate !== today) {
        merged.todayDate = today;
        merged.todayTotal = 0;
      }
      if (!Number.isInteger(merged.count) || merged.count < 0) merged.count = 0;
      if (!Number.isInteger(merged.rounds) || merged.rounds < 0) merged.rounds = 0;
      if (!Number.isInteger(merged.todayTotal) || merged.todayTotal < 0) merged.todayTotal = 0;
      if (!Number.isInteger(merged.allTimeTotal) || merged.allTimeTotal < 0) merged.allTimeTotal = 0;
      if (!TARGETS.includes(merged.target)) merged.target = 33;
      return merged;
    } catch {
      return defaults;
    }
  }

  function writeState(state) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage errors.
    }
  }

  function formatTime(iso) {
    if (!iso) return "";
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" });
  }

  function mountTasbih(container, options = {}) {
    if (!container) return;
    let state = readState();
    const compactHeading = options.heading || "السبحة الإلكترونية";

    function render() {
      const degree = state.target > 0
        ? Math.min(360, Math.round((state.count / state.target) * 360))
        : (state.count % 100) * 3.6;
      const targetLabel = state.target > 0 ? `من ${state.target}` : "مفتوح";
      const lastLabel = state.lastTime ? ` · آخر تسبيح: <b>${escapeHtml(formatTime(state.lastTime))}</b>` : "";

      container.innerHTML = `
        <div class="tasbih-card">
          <h2>${escapeHtml(compactHeading)}</h2>
          <p class="tasbih-subtitle">اختر الذكر واضغط على الدائرة للتسبيح، يُحفظ العدّ تلقائيًا على جهازك.</p>
          <div class="tasbih-presets" role="group" aria-label="اختيار الذكر">
            ${PRESETS.map(phrase => `
              <button type="button" class="tasbih-chip ${state.phrase === phrase ? "active" : ""}" data-tasbih-phrase="${escapeHtml(phrase)}">${escapeHtml(phrase)}</button>
            `).join("")}
          </div>
          <p class="tasbih-phrase">${escapeHtml(state.phrase)}</p>
          <div class="tasbih-target-row" role="group" aria-label="هدف التسبيح">
            <span>الهدف:</span>
            ${TARGETS.map(target => `
              <button type="button" class="tasbih-target-btn ${state.target === target ? "active" : ""}" data-tasbih-target="${target}">${target === 0 ? "مفتوح" : target}</button>
            `).join("")}
          </div>
          <button type="button" class="tasbih-dial" data-tasbih-inc="true" aria-label="اضغط للتسبيح" style="--tasbih-deg:${degree}deg">
            <span class="tasbih-dial-ring" aria-hidden="true"></span>
            <span>
              <strong class="tasbih-count">${state.count}</strong>
              <small class="tasbih-count-sub">${targetLabel}</small>
            </span>
          </button>
          <div class="tasbih-stats">
            <span>الدورات: <b>${state.rounds}</b></span>
            <span>اليوم: <b>${state.todayTotal}</b></span>
            <span>الإجمالي: <b>${state.allTimeTotal}</b>${lastLabel}</span>
          </div>
          <div class="tasbih-controls">
            <button type="button" class="adhkar-btn" data-tasbih-reset="current">تصفير العدّاد الحالي</button>
            <button type="button" class="adhkar-btn" data-tasbih-reset="rounds">تصفير الدورات</button>
          </div>
        </div>
      `;
    }

    container.addEventListener("click", event => {
      const incBtn = event.target.closest("[data-tasbih-inc]");
      const phraseBtn = event.target.closest("[data-tasbih-phrase]");
      const targetBtn = event.target.closest("[data-tasbih-target]");
      const resetBtn = event.target.closest("[data-tasbih-reset]");

      if (incBtn) {
        if (navigator.vibrate) navigator.vibrate(15);
        state.count += 1;
        state.todayTotal += 1;
        state.allTimeTotal += 1;
        state.lastTime = new Date().toISOString();
        state.todayDate = todayKey();
        if (state.target > 0 && state.count >= state.target) {
          state.rounds += 1;
          state.count = 0;
          if (navigator.vibrate) navigator.vibrate([30, 50, 30]);
        }
        writeState(state);
        render();
        container.querySelector("[data-tasbih-inc]")?.focus({ preventScroll: true });
        return;
      }

      if (phraseBtn) {
        state.phrase = phraseBtn.dataset.tasbihPhrase;
        state.count = 0;
        writeState(state);
        render();
        return;
      }

      if (targetBtn) {
        state.target = Number(targetBtn.dataset.tasbihTarget);
        if (state.target > 0 && state.count >= state.target) state.count = 0;
        writeState(state);
        render();
        return;
      }

      if (resetBtn) {
        if (resetBtn.dataset.tasbihReset === "current") {
          state.count = 0;
        } else {
          state.count = 0;
          state.rounds = 0;
        }
        writeState(state);
        render();
      }
    });

    render();
  }

  window.RafoofTasbih = {
    mount: mountTasbih,
    readState
  };

  document.querySelectorAll("[data-tasbih-mount]").forEach(element => {
    mountTasbih(element, { heading: element.dataset.tasbihHeading || "السبحة الإلكترونية" });
  });
})();
