# 東海課程衝堂篩選 Chrome Extension

根據東海課程資訊網同 origin 的 `localStorage.simSchedule`，在課程列表中隱藏與模擬課表衝堂的課程列。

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
