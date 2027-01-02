(function () {
  const STORAGE_KEY = "rafoof_adhkar_progress_v1";
  const grid = document.querySelector("#adhkarHubGrid");
  const tasbihSummary = document.querySelector("#tasbihHubSummary");
  if (!grid || !window.RAFOOF_ADHKAR) return;

  function todayKey() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, character => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function formatTime(iso) {
    if (!iso) return "";
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" });
  }

  function readAll() {
    try {
      const data = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}");
      return data && typeof data === "object" ? data : {};
    } catch {
      return {};
    }
  }

  const allProgress = readAll();
  const today = todayKey();
  const hour = new Date().getHours();
  const suggestedId = hour >= 4 && hour < 14 ? "morning" : hour >= 14 && hour < 22 ? "evening" : "sleep";

  grid.innerHTML = Object.values(window.RAFOOF_ADHKAR).map(category => {
    const saved = allProgress[category.id]?.date === today ? allProgress[category.id] : null;
    const counts = saved?.counts || {};
    const total = category.items.length;
    const done = category.items.filter(item => (counts[item.id] || 0) >= item.repeat).length;
    const percent = total ? Math.round((done / total) * 100) : 0;
    const isComplete = done === total && total > 0;
    const completedTime = isComplete && saved?.completedAt ? formatTime(saved.completedAt) : "";

    let badge = `${total} أذكار`;
    if (isComplete) badge = "مكتمل اليوم ✓";
    else if (category.id === suggestedId) badge = "مناسب الآن";

    return `
      <a class="adhkar-hub-card" href="${escapeHtml(category.href)}">
        <div class="hub-card-top">
          <span class="hub-icon tone-${escapeHtml(category.tone)}" aria-hidden="true">${escapeHtml(category.icon)}</span>
          <span class="hub-badge ${isComplete ? "done" : ""}">${escapeHtml(badge)}</span>
        </div>
        <h2>${escapeHtml(category.title)}</h2>
        <p>${escapeHtml(category.subtitle)}</p>
        <div class="hub-progress">
          <div class="hub-progress-row">
            <span>التقدم اليوم: ${done} / ${total}</span>
            ${completedTime ? `<span class="hub-completed-time">انتهيت ${escapeHtml(completedTime)}</span>` : `<span>${percent}%</span>`}
          </div>
          <div class="hub-progress-track"><i style="width:${percent}%"></i></div>
        </div>
      </a>
    `;
  }).join("");

  if (tasbihSummary && window.RafoofTasbih) {
    const tasbih = window.RafoofTasbih.readState();
    tasbihSummary.textContent = `تسبيحك اليوم: ${tasbih.todayTotal} · الإجمالي المحفوظ: ${tasbih.allTimeTotal}`;
  }
})();
