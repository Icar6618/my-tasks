const STORAGE_KEY = "my-tasks-local-done-v1";
const THEME_KEY = "my-tasks-theme-v1";

let allTasks = [];
let currentFilter = "all";
let searchQuery = "";

const elGroups = document.getElementById("task-groups");
const elUpdated = document.getElementById("last-updated");
const elSearch = document.getElementById("search-input");
const elThemeToggle = document.getElementById("theme-toggle");

function loadLocalDone() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveLocalDone(map) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
}

function initTheme() {
  const saved = localStorage.getItem(THEME_KEY) || "dark";
  document.documentElement.setAttribute("data-theme", saved);
  elThemeToggle.textContent = saved === "dark" ? "☀️" : "🌙";
}

elThemeToggle.addEventListener("click", () => {
  const current = document.documentElement.getAttribute("data-theme") || "dark";
  const next = current === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem(THEME_KEY, next);
  elThemeToggle.textContent = next === "dark" ? "☀️" : "🌙";
});

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function parseDueDate(dueStr) {
  if (!dueStr) return null;
  const parts = dueStr.split("-").map(Number);
  if (parts.length !== 3) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function getDueMeta(dueStr, isDone) {
  if (!dueStr) {
    return { label: "Без срока", cls: "badge-category", diffDays: 9999, bucket: "later" };
  }
  const today = startOfDay(new Date());
  const due = parseDueDate(dueStr);
  const diffDays = Math.round((due - today) / (1000 * 60 * 60 * 24));
  const formatted = due.toLocaleDateString("ru-RU", { day: "numeric", month: "short", year: due.getFullYear() !== today.getFullYear() ? "numeric" : undefined });

  if (isDone) {
    return { label: `Срок: ${formatted}`, cls: "badge-done", diffDays, bucket: "done" };
  }
  if (diffDays < 0) {
    const overdue = Math.abs(diffDays);
    return { label: `Просрочено на ${overdue} дн. (${formatted})`, cls: "badge-overdue", diffDays, bucket: "overdue" };
  }
  if (diffDays === 0) {
    return { label: `Сегодня (${formatted})`, cls: "badge-soon", diffDays, bucket: "today" };
  }
  if (diffDays === 1) {
    return { label: `Завтра (${formatted})`, cls: "badge-soon", diffDays, bucket: "upcoming" };
  }
  if (diffDays <= 7) {
    return { label: `Через ${diffDays} дн. (${formatted})`, cls: "badge-date", diffDays, bucket: "upcoming" };
  }
  return { label: formatted, cls: "badge-date", diffDays, bucket: "later" };
}

function priorityLabel(p) {
  if (p === "high") return { text: "Высокий", cls: "badge-priority-high" };
  if (p === "medium") return { text: "Средний", cls: "badge-priority-medium" };
  return { text: "Низкий", cls: "badge-priority-low" };
}

function isTaskDone(task, localDone) {
  if (Object.prototype.hasOwnProperty.call(localDone, task.id)) {
    return localDone[task.id];
  }
  return task.status === "done";
}

function updateStats(localDone) {
  let active = 0;
  let urgent = 0;
  let done = 0;

  allTasks.forEach((task) => {
    const completed = isTaskDone(task, localDone);
    if (completed) {
      done++;
    } else {
      active++;
      const meta = getDueMeta(task.dueDate, false);
      if (meta.diffDays <= 1 || task.priority === "high") {
        urgent++;
      }
    }
  });

  document.getElementById("stat-total").textContent = allTasks.length;
  document.getElementById("stat-active").textContent = active;
  document.getElementById("stat-urgent").textContent = urgent;
  document.getElementById("stat-done").textContent = done;
}

function render() {
  const localDone = loadLocalDone();
  updateStats(localDone);

  const query = searchQuery.trim().toLowerCase();
  const filtered = allTasks.filter((task) => {
    const completed = isTaskDone(task, localDone);
    const meta = getDueMeta(task.dueDate, completed);

    if (currentFilter === "active" && completed) return false;
    if (currentFilter === "done" && !completed) return false;
    if (currentFilter === "overdue" && (completed || meta.diffDays >= 0)) return false;

    if (query) {
      const hay = `${task.title} ${task.description || ""} ${task.category || ""}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    elGroups.innerHTML = `<div class="empty-state">Задач по выбранному фильтру пока нет.</div>`;
    return;
  }

  const buckets = {
    overdue: { title: "Просрочено", items: [] },
    today: { title: "На сегодня", items: [] },
    upcoming: { title: "Ближайшие 7 дней", items: [] },
    later: { title: "Позже / Без срока", items: [] },
    done: { title: "Выполнено", items: [] },
  };

  filtered.forEach((task) => {
    const completed = isTaskDone(task, localDone);
    const meta = getDueMeta(task.dueDate, completed);
    buckets[completed ? "done" : meta.bucket].items.push({ task, completed, meta });
  });

  Object.values(buckets).forEach((b) => {
    b.items.sort((a, bItem) => a.meta.diffDays - bItem.meta.diffDays);
  });

  elGroups.innerHTML = "";
  Object.values(buckets).forEach((bucket) => {
    if (bucket.items.length === 0) return;

    const section = document.createElement("section");
    section.className = "group";

    const heading = document.createElement("h2");
    heading.className = "group-title";
    heading.innerHTML = `${bucket.title} <span class="group-count">${bucket.items.length}</span>`;
    section.appendChild(heading);

    const list = document.createElement("div");
    list.className = "task-list";

    bucket.items.forEach(({ task, completed, meta }) => {
      const card = document.createElement("article");
      card.className = `task-card${completed ? " is-done" : ""}`;

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "task-check";
      checkbox.checked = completed;
      checkbox.addEventListener("change", () => {
        const nextLocal = loadLocalDone();
        nextLocal[task.id] = checkbox.checked;
        saveLocalDone(nextLocal);
        render();
      });

      const body = document.createElement("div");
      body.className = "task-body";

      const p = priorityLabel(task.priority);
      body.innerHTML = `
        <div class="task-top">
          <div class="task-title">${escapeHtml(task.title)}</div>
        </div>
        ${task.description ? `<p class="task-desc">${escapeHtml(task.description)}</p>` : ""}
        <div class="task-meta">
          <span class="badge ${meta.cls}">📅 ${escapeHtml(meta.label)}</span>
          <span class="badge ${p.cls}">${p.text}</span>
          ${task.category ? `<span class="badge badge-category">${escapeHtml(task.category)}</span>` : ""}
        </div>
      `;

      card.appendChild(checkbox);
      card.appendChild(body);
      list.appendChild(card);
    });

    section.appendChild(list);
    elGroups.appendChild(section);
  });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

document.querySelectorAll(".filter-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentFilter = btn.dataset.filter;
    render();
  });
});

elSearch.addEventListener("input", (e) => {
  searchQuery = e.target.value;
  render();
});

async function loadTasks() {
  try {
    const res = await fetch(`tasks.json?t=${Date.now()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    allTasks = Array.isArray(data.tasks) ? data.tasks : [];
    if (data.updatedAt) {
      const dt = new Date(data.updatedAt);
      elUpdated.textContent = `Обновлено: ${dt.toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}`;
    } else {
      elUpdated.textContent = "Список задач";
    }
    render();
  } catch (err) {
    elUpdated.textContent = "Ошибка загрузки tasks.json";
    elGroups.innerHTML = `<div class="empty-state">Не удалось загрузить задачи: ${escapeHtml(err.message)}</div>`;
  }
}

initTheme();
loadTasks();
