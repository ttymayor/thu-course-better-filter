import { hasTimeConflict, parseSimSchedule, parseTimeroom } from "../shared/schedule";

type FilterState = {
  enabled: boolean;
};

type FilterStatus = {
  enabled: boolean;
  hiddenCount: number;
  scheduleSlots: number;
  error?: string;
};

const HIDDEN_CLASS = "thu-course-better-filter-hidden";
const CONTROL_CLASS = "thu-course-better-filter-control";
const CONTROL_DARK_CLASS = "thu-course-better-filter-control--dark";
const CONTROL_INPUT_CLASS = "thu-course-better-filter-control-input";
const CONTROL_THUMB_CLASS = "thu-course-better-filter-control-thumb";
const CONTROL_STATUS_CLASS = "thu-course-better-filter-control-status";
const STYLE_ID = "thu-course-better-filter-style";
const STATUS_STORAGE_KEY = "thuCourseFilterStatus";
const COURSE_TABLE_ID = "course-table";

let filterEnabled = false;
let observer: MutationObserver | undefined;
let applyTimer: number | undefined;
let lastStatusKey = "";

void initialize();

async function initialize(): Promise<void> {
  injectStyle();

  const stored = await chrome.storage.sync.get("filterEnabled");
  filterEnabled = Boolean(stored.filterEnabled);
  applyFilter();

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "sync" || !changes.filterEnabled) {
      return;
    }

    filterEnabled = Boolean(changes.filterEnabled.newValue);
    applyFilter();
  });

  chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    if (isApplyRequest(message)) {
      filterEnabled = message.enabled;
      applyFilter();
      sendResponse({ ok: true });
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key === "bs-theme") {
      syncInlineTheme();
    }
  });

  observer = new MutationObserver(scheduleApply);
  observer.observe(document.body, {
    childList: true,
    subtree: true
  });
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class", "data-bs-theme"]
  });
}

function scheduleApply(): void {
  if (applyTimer !== undefined) {
    window.clearTimeout(applyTimer);
  }

  applyTimer = window.setTimeout(() => {
    applyTimer = undefined;
    applyFilter();
  }, 150);
}

function applyFilter(): void {
  const tables = findCourseTables();
  ensureInlineControls(tables);

  const rows = findCourseRows(tables);

  if (!filterEnabled) {
    showAllRows(rows);
    updateStatus({ enabled: false, hiddenCount: 0, scheduleSlots: 0 });
    return;
  }

  let occupiedSlots;
  try {
    occupiedSlots = parseSimSchedule(window.localStorage.getItem("simSchedule"));
  } catch {
    showAllRows(rows);
    updateStatus({
      enabled: true,
      hiddenCount: 0,
      scheduleSlots: 0,
      error: "simSchedule 不是有效的 JSON"
    });
    return;
  }

  if (occupiedSlots.length === 0) {
    showAllRows(rows);
    updateStatus({
      enabled: true,
      hiddenCount: 0,
      scheduleSlots: 0,
      error: "找不到可比對的 simSchedule 課程時間"
    });
    return;
  }

  let hiddenCount = 0;
  for (const row of rows) {
    const candidateSlots = parseTimeroom(row.timeroom);
    const shouldHide = hasTimeConflict(candidateSlots, occupiedSlots);
    row.element.classList.toggle(HIDDEN_CLASS, shouldHide);

    if (shouldHide) {
      hiddenCount += 1;
    }
  }

  updateStatus({
    enabled: true,
    hiddenCount,
    scheduleSlots: occupiedSlots.length
  });
}

function findCourseTables(): Array<{ element: HTMLTableElement; timeColumnIndex: number }> {
  const result: Array<{ element: HTMLTableElement; timeColumnIndex: number }> = [];
  const courseTable = document.getElementById(COURSE_TABLE_ID);
  const tables = courseTable instanceof HTMLTableElement ? [courseTable] : [];

  for (const table of tables) {
    const timeColumnIndex = findTimeColumnIndex(table);
    if (timeColumnIndex === -1 || !tableHasTimeroomRows(table, timeColumnIndex)) {
      continue;
    }

    result.push({ element: table, timeColumnIndex });
  }

  return result;
}

function findCourseRows(
  tables: Array<{ element: HTMLTableElement; timeColumnIndex: number }>
): Array<{ element: HTMLTableRowElement; timeroom: string }> {
  const result: Array<{ element: HTMLTableRowElement; timeroom: string }> = [];

  for (const table of tables) {
    const bodyRows = Array.from(table.element.querySelectorAll<HTMLTableRowElement>("tbody tr"));
    const rows =
      bodyRows.length > 0
        ? bodyRows
        : Array.from(table.element.querySelectorAll<HTMLTableRowElement>("tr"));

    for (const row of rows) {
      const cells = Array.from(row.querySelectorAll("td"));
      const cell = cells[table.timeColumnIndex];
      if (!cell) {
        continue;
      }

      const timeroom = cell.textContent?.trim() ?? "";
      if (parseTimeroom(timeroom).length === 0) {
        row.classList.remove(HIDDEN_CLASS);
        continue;
      }

      result.push({ element: row, timeroom });
    }
  }

  return result;
}

function tableHasTimeroomRows(table: HTMLTableElement, timeColumnIndex: number): boolean {
  const rows = Array.from(table.querySelectorAll<HTMLTableRowElement>("tbody tr, tr"));

  return rows.some((row) => {
    const cell = Array.from(row.querySelectorAll("td"))[timeColumnIndex];
    const timeroom = cell?.textContent?.trim() ?? "";
    return parseTimeroom(timeroom).length > 0;
  });
}

function findTimeColumnIndex(table: HTMLTableElement): number {
  const headerRows = Array.from(table.querySelectorAll("thead tr, tr")).slice(0, 3);

  for (const row of headerRows) {
    const headers = Array.from(row.querySelectorAll("th, td"));
    const index = headers.findIndex((header) => {
      const text = header.textContent?.replace(/\s+/g, "") ?? "";
      return text.includes("時間地點") || text.includes("上課時間") || text.includes("時間");
    });

    if (index !== -1) {
      return index;
    }
  }

  return 3;
}

function showAllRows(rows: Array<{ element: HTMLTableRowElement }>): void {
  for (const row of rows) {
    row.element.classList.remove(HIDDEN_CLASS);
  }

  for (const row of document.querySelectorAll(`.${HIDDEN_CLASS}`)) {
    row.classList.remove(HIDDEN_CLASS);
  }
}

function injectStyle(): void {
  if (document.getElementById(STYLE_ID)) {
    return;
  }

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .${HIDDEN_CLASS} { display: none !important; }
    .${CONTROL_CLASS} {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin: 12px 0 8px;
      padding: 10px 12px;
      border: 1px solid #d7dee8;
      border-radius: 8px;
      background: #ffffff;
      color: #17202a;
      font: 14px/1.4 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    .${CONTROL_CLASS} label {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      margin: 0;
      cursor: pointer;
      font-weight: 600;
    }
    .${CONTROL_INPUT_CLASS} {
      position: relative;
      display: inline-flex;
      align-items: center;
      width: 44px;
      height: 24px;
      flex: 0 0 auto;
      padding: 0;
      border: 2px solid transparent;
      border-radius: 9999px;
      background: #d7dee8;
      cursor: pointer;
      transition: background-color 150ms ease, box-shadow 150ms ease;
    }
    .${CONTROL_INPUT_CLASS}[data-state="checked"] {
      background: #2166d5;
    }
    .${CONTROL_INPUT_CLASS}:focus-visible {
      outline: 2px solid #2166d5;
      outline-offset: 2px;
    }
    .${CONTROL_THUMB_CLASS} {
      display: block;
      width: 20px;
      height: 20px;
      border-radius: 9999px;
      background: #ffffff;
      box-shadow: 0 1px 3px rgb(0 0 0 / 0.25);
      transform: translateX(0);
      transition: transform 150ms ease;
      pointer-events: none;
    }
    .${CONTROL_INPUT_CLASS}[data-state="checked"] .${CONTROL_THUMB_CLASS} {
      transform: translateX(20px);
    }
    .${CONTROL_STATUS_CLASS} {
      min-width: 0;
      color: #5f6b7a;
      font-size: 12px;
      text-align: right;
    }
    .${CONTROL_CLASS}.${CONTROL_DARK_CLASS} {
      border-color: #2f3542;
      background: #111827;
      color: #f8fafc;
      box-shadow: 0 1px 2px rgb(0 0 0 / 0.35);
    }
    .${CONTROL_CLASS}.${CONTROL_DARK_CLASS} .${CONTROL_STATUS_CLASS} {
      color: #cbd5e1;
    }
    .${CONTROL_CLASS}.${CONTROL_DARK_CLASS} .${CONTROL_INPUT_CLASS} {
      background: #334155;
    }
    .${CONTROL_CLASS}.${CONTROL_DARK_CLASS} .${CONTROL_INPUT_CLASS}[data-state="checked"] {
      background: #60a5fa;
    }
    .${CONTROL_CLASS}.${CONTROL_DARK_CLASS} .${CONTROL_INPUT_CLASS}:focus-visible {
      outline-color: #60a5fa;
    }
  `;
  document.documentElement.append(style);
}

function updateStatus(status: FilterStatus): void {
  updateInlineControls(status);

  const nextStatusKey = getStatusKey(status);
  if (nextStatusKey === lastStatusKey) {
    return;
  }

  lastStatusKey = nextStatusKey;
  void chrome.storage.local.set({ [STATUS_STORAGE_KEY]: status });
}

function ensureInlineControls(
  tables: Array<{ element: HTMLTableElement; timeColumnIndex: number }>
): void {
  const activeTables = new Set(tables.map((table) => table.element));
  const isDarkTheme = getPageTheme() === "dark";

  for (const control of document.querySelectorAll<HTMLElement>(`.${CONTROL_CLASS}`)) {
    if (!(control.nextElementSibling instanceof HTMLTableElement)) {
      control.remove();
      continue;
    }

    if (!activeTables.has(control.nextElementSibling)) {
      control.remove();
    }
  }

  for (const table of tables) {
    if (table.element.previousElementSibling?.classList.contains(CONTROL_CLASS)) {
      table.element.previousElementSibling.classList.toggle(CONTROL_DARK_CLASS, isDarkTheme);
      continue;
    }

    table.element.before(createInlineControl(isDarkTheme));
  }

  syncInlineInputs();
}

function createInlineControl(isDarkTheme: boolean): HTMLElement {
  const control = document.createElement("div");
  control.className = CONTROL_CLASS;
  control.classList.toggle(CONTROL_DARK_CLASS, isDarkTheme);

  const label = document.createElement("label");
  const input = document.createElement("button");
  input.className = CONTROL_INPUT_CLASS;
  input.type = "button";
  input.setAttribute("role", "switch");
  setInlineSwitchState(input, filterEnabled);
  input.addEventListener("click", () => {
    filterEnabled = !filterEnabled;
    syncInlineInputs();
    void chrome.storage.sync.set({ filterEnabled });
    applyFilter();
  });

  const thumb = document.createElement("span");
  thumb.className = CONTROL_THUMB_CLASS;
  input.append(thumb);

  const labelText = document.createElement("span");
  labelText.textContent = "隱藏衝堂課程";
  label.append(input, labelText);

  const status = document.createElement("span");
  status.className = CONTROL_STATUS_CLASS;
  status.textContent = filterEnabled ? "正在比對模擬課表" : "目前未啟用";

  control.append(label, status);
  return control;
}

function syncInlineInputs(): void {
  for (const input of document.querySelectorAll<HTMLButtonElement>(`.${CONTROL_INPUT_CLASS}`)) {
    if ((input.getAttribute("aria-checked") === "true") === filterEnabled) {
      continue;
    }

    setInlineSwitchState(input, filterEnabled);
  }
}

function updateInlineControls(status: FilterStatus): void {
  syncInlineInputs();
  syncInlineTheme();

  for (const statusElement of document.querySelectorAll<HTMLElement>(
    `.${CONTROL_STATUS_CLASS}`
  )) {
    const nextText = formatInlineStatus(status);
    if (statusElement.textContent !== nextText) {
      statusElement.textContent = nextText;
    }
  }
}

function formatInlineStatus(status: FilterStatus): string {
  if (!status.enabled) {
    return "目前未啟用";
  }

  if (status.error) {
    return status.error;
  }

  return `已隱藏 ${status.hiddenCount} 門課`;
}

function syncInlineTheme(): void {
  const isDarkTheme = getPageTheme() === "dark";

  for (const control of document.querySelectorAll<HTMLElement>(`.${CONTROL_CLASS}`)) {
    control.classList.toggle(CONTROL_DARK_CLASS, isDarkTheme);
  }
}

function getPageTheme(): "dark" | "light" {
  return window.localStorage.getItem("bs-theme") === "dark" ? "dark" : "light";
}

function getStatusKey(status: FilterStatus): string {
  return JSON.stringify({
    enabled: status.enabled,
    hiddenCount: status.hiddenCount,
    scheduleSlots: status.scheduleSlots,
    error: status.error ?? ""
  });
}

function setInlineSwitchState(input: HTMLButtonElement, checked: boolean): void {
  input.setAttribute("aria-checked", String(checked));
  input.dataset.state = checked ? "checked" : "unchecked";
}

function isApplyRequest(message: unknown): message is FilterState {
  return (
    typeof message === "object" &&
    message !== null &&
    "type" in message &&
    message.type === "THU_COURSE_FILTER_APPLY" &&
    "enabled" in message &&
    typeof message.enabled === "boolean"
  );
}
