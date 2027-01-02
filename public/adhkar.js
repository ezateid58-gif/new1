(function () {
  const STORAGE_KEY = "rafoof_adhkar_progress_v1";
  const pageRoot = document.querySelector("[data-adhkar-category]");
  if (!pageRoot || !window.RAFOOF_ADHKAR) return;

  const categoryId = pageRoot.dataset.adhkarCategory;
  const category = window.RAFOOF_ADHKAR[categoryId];
  if (!category) return;

  const listEl = document.querySelector("#adhkarList");
  const summaryEl = document.querySelector("#adhkarSummary");
  const bannerEl = document.querySelector("#completionBanner");
  const otherNavEl = document.querySelector("#adhkarOtherNav");

  function todayKey() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, character => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function readAll() {
    try {
      const data = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}");
      return data && typeof data === "object" ? data : {};
    } catch {
      return {};
    }
  }

  function writeAll(all) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
    } catch {
      // Ignore storage errors.
    }
  }

  function getCategoryState() {
    const all = readAll();
    const today = todayKey();
    const current = all[categoryId];
    if (!current || current.date !== today) {
      return {
        date: today,
        counts: {},
        startedAt: "",
        completedAt: ""
      };
    }
    return {
      date: today,
      counts: current.counts && typeof current.counts === "object" ? current.counts : {},
      startedAt: current.startedAt || "",
      completedAt: current.completedAt || ""
    };
  }

  function saveCategoryState(state) {
    const all = readAll();
    all[categoryId] = state;
    writeAll(all);
  }

  function formatTime(iso) {
    if (!iso) return "";
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" });
  }

  function formatDuration(startIso, endIso) {
    if (!startIso || !endIso) return "";
    const ms = new Date(endIso).getTime() - new Date(startIso).getTime();
    if (!Number.isFinite(ms) || ms < 0) return "";
    const totalMinutes = Math.floor(ms / 60000);
    if (totalMinutes < 1) return "أقل من دقيقة";
    if (totalMinutes === 1) return "دقيقة واحدة";
    if (totalMinutes === 2) return "دقيقتان";
    if (totalMinutes <= 10) return `${totalMinutes} دقائق`;
    return `${totalMinutes} دقيقة`;
  }

  let state = getCategoryState();

  function renderOtherLinks() {
    if (!otherNavEl) return;
    const links = Object.values(window.RAFOOF_ADHKAR)
      .filter(entry => entry.id !== categoryId)
      .map(entry => `<a class="adhkar-btn" href="${escapeHtml(entry.href)}">${escapeHtml(entry.icon)} ${escapeHtml(entry.title)}</a>`)
      .join("");
    otherNavEl.innerHTML = `${links}<a class="adhkar-btn" href="/tasbih">السبحة الإلكترونية</a>`;
  }

  function render() {
    const totalItems = category.items.length;
    const doneItems = category.items.filter(item => (state.counts[item.id] || 0) >= item.repeat).length;
    const percent = totalItems ? Math.round((doneItems / totalItems) * 100) : 0;
    const allDone = doneItems === totalItems && totalItems > 0;

    let timeText = "لم تبدأ بعد اليوم";
    if (allDone && state.completedAt) {
      const duration = formatDuration(state.startedAt, state.completedAt);
      timeText = `وقت الانتهاء: ${formatTime(state.completedAt)}${duration ? ` (المدة: ${duration})` : ""}`;
    } else if (state.startedAt) {
      timeText = `بدأتها الساعة ${formatTime(state.startedAt)}`;
    }

    if (summaryEl) {
      summaryEl.innerHTML = `
        <div class="summary-meta">
          <span>التقدم: <b>${doneItems} / ${totalItems}</b> (${percent}%)</span>
          <span class="summary-time ${allDone ? "is-done" : ""}">${escapeHtml(timeText)}</span>
        </div>
        <div class="summary-actions">
          <a class="adhkar-btn" href="#tasbihSection">السبحة</a>
          <button type="button" class="adhkar-btn" id="resetCategoryBtn">إعادة العدّ</button>
        </div>
        <div class="adhkar-progress-track"><i style="width:${percent}%"></i></div>
      `;
      summaryEl.querySelector("#resetCategoryBtn")?.addEventListener("click", () => {
        if (!doneItems && !state.startedAt) return;
        state = { date: todayKey(), counts: {}, startedAt: "", completedAt: "" };
        saveCategoryState(state);
        render();
      });
    }

    if (bannerEl) {
      if (allDone && state.completedAt) {
        const duration = formatDuration(state.startedAt, state.completedAt);
        bannerEl.hidden = false;
        bannerEl.innerHTML = `
          <div>
            <h2>تقبّل الله منك — أتممت ${escapeHtml(category.title)}</h2>
            <p>وقت الانتهاء اليوم: <b>${escapeHtml(formatTime(state.completedAt))}</b>${duration ? ` · المدة المستغرقة: <b>${escapeHtml(duration)}</b>` : ""}.</p>
          </div>
          <button type="button" class="adhkar-btn adhkar-btn-primary" id="restartBannerBtn">بدء جولة جديدة</button>
        `;
        bannerEl.querySelector("#restartBannerBtn")?.addEventListener("click", () => {
          state = { date: todayKey(), counts: {}, startedAt: "", completedAt: "" };
          saveCategoryState(state);
          render();
          window.scrollTo({ top: 0, behavior: "smooth" });
        });
      } else {
        bannerEl.hidden = true;
        bannerEl.innerHTML = "";
      }
    }

    if (listEl) {
      listEl.innerHTML = category.items.map((item, idx) => {
        const count = Math.min(state.counts[item.id] || 0, item.repeat);
        const complete = count >= item.repeat;
        const remaining = item.repeat - count;
        return `
          <article class="dhikr-card ${complete ? "is-complete" : ""}" id="dhikr-${escapeHtml(item.id)}">
            <p class="dhikr-text">${escapeHtml(item.text)}</p>
            ${item.note ? `<p class="dhikr-note">${escapeHtml(item.note)}</p>` : ""}
            <div class="dhikr-footer">
              <span class="dhikr-source">${idx + 1}. ${escapeHtml(item.source)}</span>
              <div class="dhikr-controls">
                <button type="button" class="dhikr-mini-btn" data-copy-dhikr="${escapeHtml(item.id)}" aria-label="نسخ الذكر">نسخ</button>
                ${count > 0 ? `<button type="button" class="dhikr-mini-btn" data-reset-dhikr="${escapeHtml(item.id)}" aria-label="تصفير هذا الذكر">تصفير</button>` : ""}
                <button type="button" class="dhikr-count-btn ${complete ? "is-complete" : ""}" data-count-dhikr="${escapeHtml(item.id)}">
                  ${complete ? `تم ✓ (${item.repeat})` : `${count} / ${item.repeat} · باقي ${remaining}`}
                </button>
              </div>
            </div>
          </article>
        `;
      }).join("");
    }
  }

  listEl?.addEventListener("click", async event => {
    const countBtn = event.target.closest("[data-count-dhikr]");
    const resetBtn = event.target.closest("[data-reset-dhikr]");
    const copyBtn = event.target.closest("[data-copy-dhikr]");

    if (countBtn) {
      const id = countBtn.dataset.countDhikr;
      const item = category.items.find(entry => entry.id === id);
      if (!item) return;
      const current = state.counts[id] || 0;
      if (current >= item.repeat) return;

      if (!state.startedAt) state.startedAt = new Date().toISOString();
      state.counts[id] = current + 1;
      if (navigator.vibrate) navigator.vibrate(15);

      const allDone = category.items.every(entry => (state.counts[entry.id] || 0) >= entry.repeat);
      if (allDone && !state.completedAt) {
        state.completedAt = new Date().toISOString();
        if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
      }

      saveCategoryState(state);
      render();

      if (allDone && bannerEl) {
        bannerEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }

    if (resetBtn) {
      const id = resetBtn.dataset.resetDhikr;
      delete state.counts[id];
      state.completedAt = "";
      saveCategoryState(state);
      render();
      return;
    }

    if (copyBtn) {
      const id = copyBtn.dataset.copyDhikr;
      const item = category.items.find(entry => entry.id === id);
      if (!item) return;
      try {
        await navigator.clipboard.writeText(item.text);
        copyBtn.textContent = "تم النسخ";
        window.setTimeout(() => { copyBtn.textContent = "نسخ"; }, 1400);
      } catch {
        copyBtn.textContent = "تعذر النسخ";
      }
    }
  });

  renderOtherLinks();
  render();
})();
