# 東海課程衝堂篩選 Chrome Extension

根據東海課程資訊網同 origin 的 `localStorage.simSchedule`，在課程列表中隱藏與模擬課表衝堂的課程列。

篩選開關會同時出現在 Chrome extension popup，以及課程列表 table 上方。兩邊共用同一個狀態，任一邊切換都會立即同步。Popup 使用 shadcn/ui Switch；課程列表 table 上方使用同款結構與 scoped CSS，避免把 React 掛載到目標網站頁面內。
課程列表 table 上方的開關會讀取課程網站的 `localStorage.bs-theme`，值為 `dark` 時使用深色樣式，否則使用淺色樣式。

## Development

```bash
npm install
npm run build
```

到 Chrome 的 `chrome://extensions` 開啟 Developer mode，選擇 `Load unpacked`，載入 `dist` 目錄。

## simSchedule 格式

```json
{
  "year": 115,
  "term": 1,
  "courses": {
    "1008": {
      "currcode": "1008",
      "name": "計算機網路",
      "timeroom": "三/6,7,8",
      "teacher": "黃士耘",
      "credits": ""
    }
  }
}
```

`timeroom` 支援 `三/6,7,8`、`星期一/7,8`、`四/2,3,4[ST019]` 等格式。
