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
const STYLE_ID = "thu-course-better-filter-style";
const STATUS_STORAGE_KEY = "thuCourseFilterStatus";

let filterEnabled = false;
let observer: MutationObserver | undefined;
let applyTimer: number | undefined;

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

  observer = new MutationObserver(scheduleApply);
  observer.observe(document.body, {
    childList: true,
    subtree: true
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
  const rows = findCourseRows();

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

function findCourseRows(): Array<{ element: HTMLTableRowElement; timeroom: string }> {
  const result: Array<{ element: HTMLTableRowElement; timeroom: string }> = [];
  const tables = Array.from(document.querySelectorAll("table"));

  for (const table of tables) {
    const timeColumnIndex = findTimeColumnIndex(table);
    if (timeColumnIndex === -1) {
      continue;
    }

    const bodyRows = Array.from(table.querySelectorAll<HTMLTableRowElement>("tbody tr"));
    const rows =
      bodyRows.length > 0
        ? bodyRows
        : Array.from(table.querySelectorAll<HTMLTableRowElement>("tr"));

    for (const row of rows) {
      const cells = Array.from(row.querySelectorAll("td"));
      const cell = cells[timeColumnIndex];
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
  style.textContent = `.${HIDDEN_CLASS} { display: none !important; }`;
  document.documentElement.append(style);
}

function updateStatus(status: FilterStatus): void {
  void chrome.storage.local.set({ [STATUS_STORAGE_KEY]: status });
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
