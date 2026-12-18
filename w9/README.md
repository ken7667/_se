# PulseBoard（習慣打卡板）

一個可部署到 Cloudflare 的小型全端網站：用「看板代號」建立自己的習慣追蹤板，記錄最近 7 天打卡。  
前端是靜態頁面（Workers Assets），後端是 Cloudflare Worker API，資料儲存在 D1（SQLite）。

> 本作業使用 opencode 協助製作。

## 功能

- 建立/切換看板代號（space）
- 新增習慣（名稱 + 顏色）
- 7 天打卡格子（點擊切換）
- 統計：習慣數、今日完成率、7 天打卡數、最長連續天數
- 刪除習慣（連同打卡紀錄）

## 專案結構

```text
w9/
├─ public/            # 前端靜態檔（index.html / style.css / app.js）
├─ src/worker.js      # Worker API（/api/*）
├─ schema.sql         # D1 資料表
├─ wrangler.jsonc     # Cloudflare 設定
└─ package.json
```

## 本機開發

1. 安裝依賴

```bash
npm install
```

2. 建立本機 D1 資料表

```bash
npm run db:init
```

3. 啟動本機開發

```bash
npm run dev
```

開啟終端顯示的本機網址（通常是 `http://localhost:8787`）。

## 部署到 Cloudflare

1. 登入 Cloudflare

```bash
npx wrangler login
```

2. 建立 D1 資料庫（第一次）

```bash
npx wrangler d1 create pulseboard-db
```

把輸出的 `database_id` 貼回 `wrangler.jsonc` 的 `d1_databases[0].database_id`。

3. 套用遠端資料表（第一次/更新 schema 時）

```bash
npm run db:init:remote
```

4. 部署

```bash
npm run deploy
```

部署完成後 Wrangler 會顯示 `*.workers.dev` 網址。

## API

- `GET /api/board?space=<space>&days=7`：取得看板資料
- `POST /api/habits`：新增習慣（JSON: `{ space, name, color }`）
- `DELETE /api/habits/:id?space=<space>`：刪除習慣
- `POST /api/checkins/toggle`：切換打卡（JSON: `{ space, habitId, day }`）

## 注意

- `space` 只是看板代號，不是帳號密碼系統；知道代號的人可看到同一看板。
- 本專案為課程作業示範，重點在 Cloudflare Workers + D1 + 靜態資產部署流程。
