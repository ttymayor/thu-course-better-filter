import { useEffect, useState } from "react";

type FilterStatus = {
  enabled: boolean;
  hiddenCount: number;
  scheduleSlots: number;
  error?: string;
};

const STATUS_STORAGE_KEY = "thuCourseFilterStatus";

export function Popup() {
  const [enabled, setEnabled] = useState(false);
  const [status, setStatus] = useState<FilterStatus | null>(null);
  const [isSaving, setIsSaving] = useState(true);

  useEffect(() => {
    let mounted = true;

    void Promise.all([
      chrome.storage.sync.get("filterEnabled"),
      chrome.storage.local.get(STATUS_STORAGE_KEY)
    ]).then(([syncValues, localValues]) => {
      if (!mounted) {
        return;
      }

      setEnabled(Boolean(syncValues.filterEnabled));
      setStatus(readStatus(localValues[STATUS_STORAGE_KEY]));
      setIsSaving(false);
    });

    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName === "local" && changes[STATUS_STORAGE_KEY]) {
        setStatus(readStatus(changes[STATUS_STORAGE_KEY].newValue));
      }

      if (areaName === "sync" && changes.filterEnabled) {
        setEnabled(Boolean(changes.filterEnabled.newValue));
      }
    };

    chrome.storage.onChanged.addListener(listener);
    return () => {
      mounted = false;
      chrome.storage.onChanged.removeListener(listener);
    };
  }, []);

  async function updateEnabled(nextEnabled: boolean): Promise<void> {
    setEnabled(nextEnabled);
    setIsSaving(true);
    await chrome.storage.sync.set({ filterEnabled: nextEnabled });
    await notifyActiveTab(nextEnabled);
    setIsSaving(false);
  }

  const statusText = getStatusText(enabled, status);

  return (
    <main className="popup">
      <header className="popup__header">
        <h1>課程衝堂篩選</h1>
        <p>依照模擬課表隱藏課程資訊網上的衝堂課程。</p>
      </header>

      <label className="switch-row">
        <span>
          <strong>隱藏衝堂課程</strong>
          <small>{isSaving ? "更新中..." : statusText}</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={enabled}
          disabled={isSaving}
          onChange={(event) => void updateEnabled(event.target.checked)}
        />
      </label>
    </main>
  );
}

function getStatusText(enabled: boolean, status: FilterStatus | null): string {
  if (!enabled) {
    return "目前未啟用";
  }

  if (status?.error) {
    return status.error;
  }

  if (!status) {
    return "打開課程資訊網後會自動套用";
  }

  return `已隱藏 ${status.hiddenCount} 門課，依 ${status.scheduleSlots} 個時段比對`;
}

function readStatus(value: unknown): FilterStatus | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const candidate = value as Partial<FilterStatus>;
  if (
    typeof candidate.enabled !== "boolean" ||
    typeof candidate.hiddenCount !== "number" ||
    typeof candidate.scheduleSlots !== "number"
  ) {
    return null;
  }

  return {
    enabled: candidate.enabled,
    hiddenCount: candidate.hiddenCount,
    scheduleSlots: candidate.scheduleSlots,
    error: typeof candidate.error === "string" ? candidate.error : undefined
  };
}

async function notifyActiveTab(enabled: boolean): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab.id) {
    return;
  }

  try {
    await chrome.tabs.sendMessage(tab.id, {
      type: "THU_COURSE_FILTER_APPLY",
      enabled
    });
  } catch {
    // The active tab may not be course.thu.edu.tw or may not have the content script loaded.
  }
}
