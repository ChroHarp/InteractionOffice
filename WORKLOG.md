# InteractionOffice 開發工作日誌

## 2026-12-07｜Phase 0–3 建置完成與 Phase 4 本機驗證

### 環境與專案位置說明
- 原規劃路徑為 `d:\GitHub\InteractionOffice`，因本機檔案系統僅有 `C:\` 與 `G:\`（無 `D:\` 磁碟機），最初於 `C:\Users\ChroH\.gemini\antigravity\scratch\InteractionOffice` 建立專案並完成 `git init` 初始化；已於 2026-12-07 19:49 完整搬移並整合至目前工作區 `C:\DATA\Git\InteractionOffice`。

### 已完成工作項目

1. **Phase 0｜技術驗證（Ink Studio POC）與環境搭建**
   - 因 `@shapeshift-labs/ink-studio` 尚未發佈至 npmjs（404），且本機 Git 全域規則將 GitHub HTTPS 重寫為 SSH 造成公鑰驗證失敗，改以 GitHub main 分支 tarball 安裝 `@shapeshift-labs/ink-studio@0.1.0`，並於套件內執行 `scripts/build.js` 產出瀏覽器與 Node 建置產物。
   - 撰寫 `scripts/sync-vendor.js`（`npm run sync:vendor`），將輕量化 `ink-studio.bake.js`、`webgl.mjs` 與 `src/`（含 `show/`、`vendor/`、`webgl/` 等共 119 個 ES 模組相依檔）同步至 `vendor/ink-studio/`，驗證 `Missing: 0`。

2. **Phase 1｜Notion 42 件公開專案資料匯出**
   - 透過 Notion MCP 查詢 `開發專案目錄` 並逐頁讀取 42 筆公開專案子頁之 icon、簡介、使用方式與線上／GitHub 連結，產出 [data/projects.json](./data/projects.json)。
   - 驗證分類筆數與規劃書 100% 吻合：行政業務 `2`、互動教具與遊戲 `11`、數學與研究工具 `11`、班級系統 `8`、AI 教學與備課 `5`、自動化與開發工具 `4`、硬體與 3D 設計 `1`（合計 `42` 筆）。
   - 建立 [data/categories.json](./data/categories.json)，定義 7 大互動物件之 `aabb`（彼此互不重疊）、`labelAnchor`、特寫相機參數與 2D 降級熱點座標。

3. **Phase 2｜HD-2D 辦公室場景建置與預先烘焙**
   - 撰寫 [scripts/bake-office.js](./scripts/bake-office.js)（`npm run bake`），以 Ink Studio SDF 搭建等角微縮教師研究室（含實木地板、雙牆面、地毯、1 盞主方向光 + 2 盞點光源、110 顆漂浮光塵粒子及 7 座專屬互動物件）：
     - 💻 辦公桌電腦（行政業務）
     - 🕹️ 遊戲展示櫃／桌遊桌（互動教具與遊戲）
     - 📐 黑板／幾何模型區（數學與研究工具）
     - 🏫 班級公佈欄／書櫃（班級系統）
     - 🤖 備課工作站／麥克風（AI 教學與備課）
     - ⚙️ 工具架／伺服器主機（自動化與開發工具）
     - 🛠️ 3D 列印機／創客角（硬體與 3D 設計）
   - 產出精簡二進位 Splat 檔 `assets/office.splats.bin`（`3.35 MB`）、中繼設定 `assets/office.meta.json` 與 `960×540` CPU 算圖降級底圖 `assets/office-fallback.png`。
   - **效能預算檢查**：總 Splat 數為 **54,862 splats**（實體 `54,752` + 光塵 `110`），精準落於規劃書 `5 萬～10 萬 Splats` 跨平台流暢預算區間內。

4. **Phase 3｜雙層疊加 UI 與互動邏輯實作**
   - 建立 `index.html`、`styles/main.css`、`src/camera.js`、`src/scene-loader.js`、`src/app.js` 與 `scripts/dev-server.js`：
     - **底層渲染**：鎖定 `960×540` 內部解析度（`devicePixelRatio = 1` + CSS `image-rendering: pixelated`），靜止狀態自動降至 `24fps` 休眠節能，運鏡／懸停時切換回 `60fps`。
     - **空間互動**：實作對齊 Ink Studio `CameraLens` 投影矩陣的 `Ray-AABB` 射線點擊檢測、2D 投影浮動標籤、平滑指數阻尼 Lerp 運鏡與全景視差微動。
     - **表層 UI**：像素雙層邊框 + `backdrop-filter: blur(4px)` 毛玻璃面板、可收合底部 7 大分類快速導覽列、右側類別抽屜（含即時關鍵字搜尋）、原生 `<dialog closedby="any">` 專案專頁彈窗，以及階層式 `ESC` 導覽與手機 RWD 底部抽屜版面。
     - **自動降級（Graceful Fallback）**：偵測無 WebGL 2、啟動異常、前 3 秒平均低於 `20 FPS` 或 `?fallback=1` 時，自動切換至 `assets/office-fallback.png` + 7 個百分比定位熱點按鈕，且僅在需要時動態載入 `webgl.mjs`。

5. **Phase 4｜本機驗證結果**
   - 透過本機伺服器 `http://127.0.0.1:4173/` 進行桌面端（`1280×800`）、降級預覽（`?fallback=1`）與行動端（`390×844`）實機測試：
     - 全站靜態資源 HTTP 200、Console 零錯誤。
     - 註：內建無頭預覽瀏覽器環境未開啟 WebGL 2，因此自動化驗證觸發並確認了「無 WebGL 2 自動降級」流程、7 大分類抽屜、`"LaTeX"` 搜尋篩選、`<dialog>` 專案詳情、兩段式 `ESC` 關閉與手機底部抽屜版面；WebGL 2 即時 Splat 渲染與 3D Ray-AABB 互動建議於具備 GPU 的桌面瀏覽器（Chrome / Edge）執行 `npm run dev` 後做最終目視確認。

### 下一步待辦（部署階段）
- [x] 建立 GitHub 儲存庫並推送程式碼至 `ChroHarp/InteractionOffice`（`main` 分支）。
- [ ] 連接 Vercel 或 GitHub Pages 正式發布上線。

---

## 2026-12-07｜Phase 5｜場景擴建、雙層 HD LOD、互動動態與 UI 精簡

### 已完成升級項目

1. **辦公室空間擴大與建築細節重構（[scripts/bake-office.js](./scripts/bake-office.js)）**
   - 地板面積由 `8.7 × 8.3` 擴增至 `14.4 × 13.0`（牆高 `5.0`），7 大互動站點拉開寬敞走道，並新增木質護牆板（wainscoting）、線板、左側四格暮光窗、角落盆栽與中央祖母綠金邊地毯。
   - 降低表面抖動（`S.wob: 0.012`）、細化主體 SDF 取樣精度（`res: 0.045–0.062`），修正 `S.torus` 3×3 正交基底（`torusFrame`）使幾何環面、黑板圓環、齒輪、料捲與喇叭高音環正確呈現。
   - 升級為 **95 顆**飄浮光塵粒子（混用微風搖曳 `k: 11` 與上升螺旋飄散 `k: 3`），總計 **128,760 splats**（`assets/office.splats.bin` `7.86 MB`）。
   - 內部算圖解析度與降級底圖（`assets/office-fallback.png`）由 `960×540` 升級至 **`1280×720`**，並移除 `image-rendering: pixelated` 避免縮放鋸齒閃動。

2. **標籤隱藏改為滑過顯示、移除左上角多餘面板（[index.html](./index.html)、[styles/main.css](./styles/main.css)、[src/app.js](./src/app.js)）**
   - WebGL 3D 模式與靜態降級模式皆預設隱藏物件標籤，僅於滑鼠滑過（或鍵盤聚焦）時才浮現顯示。
   - 移除左上角 `.hud-header`（標題、狀態膠囊與獨立返回鈕），將返回全景整合至右側抽屜的 **`✕ 返回全景`** 按鈕（並保留 `ESC` 返回）。
   - 開頭載入畫面改為三層擴散波紋（`.loader-ripple`）＋核心光點＋8 顆軌道粒子動態（移除進度條）。

3. **緊密選取區、滑過提亮與主題式 GPU 動態（[data/categories.json](./data/categories.json)、[src/app.js](./src/app.js)）**
   - 為 7 個物件建立互不重疊且貼合家具的 `hitBoxes`（排除地板、地毯與空白空氣），同時用於 `Ray-AABB` 選取、2D 降級感應區投影與 Splats 分組。
   - 滑過場景物件或底部快速導覽列時，透過 `buildObjectHighlights()` / `setHighlighted()` 與 `changedRows` 局部上傳提亮該物件，並依物件特性觸發專屬 GPU 動態（如螢幕／LED 閃爍、多面體懸浮起伏、桌遊機台彈跳、3D 列印頭起伏等）。

4. **轉正特寫與雙層（2-Tier LOD）原地高精細替換（[scripts/bake-hd-objects.js](./scripts/bake-hd-objects.js)、[src/scene-loader.js](./src/scene-loader.js)、[src/camera.js](./src/camera.js)、[src/app.js](./src/app.js)）**
   - 修正 [src/app.js](./src/app.js) `KIT` / `PixelLook` 詞法全域變數檢查與前 3 秒 FPS 測速節流，解決誤判「無 WebGL 2」切入降級模式的問題。
   - 在 [src/camera.js](./src/camera.js) 加入 `yaw` 最短角度插值，將 7 座物件的特寫相機改為正面平視（`yaw: 0` 或 `1.5708`，`dist: 6.8–8.8`）與響應式構圖（桌面版置左 `[0.35, 0.52]`、手機版置上 `[0.5, 0.30]`）。
   - 新增 `npm run bake:hd`（[scripts/bake-hd-objects.js](./scripts/bake-hd-objects.js)），以辦公室真實世界座標與相同光源烘焙 7 座高精細物件（`assets/hd/<id>.splats.bin`，每座 `18,514–55,365 splats`）；點選物件後透過 `loadHdObjectScene()` 懶載入並快取，於原場景內將該物件低解析 Splats 設為 `alpha = 0` 原地替換為高精細版本，保留完整辦公室背景與單一連續運鏡、完全無跳轉或黑底斷層。

### 驗證結果
- `node --check` 通過 `src/app.js`、`src/camera.js`、`src/scene-loader.js`、`scripts/bake-office.js`、`scripts/bake-hd-objects.js`。
- `node scripts/bake-office.js` 與 `node scripts/bake-hd-objects.js` 皆正常執行並產出對應 `.splats.bin`、`.meta.json` 與 `1280×720` 降級底圖。
- 已驗證 7 組 `hitBoxes` 擷取 Splat 數（`5,071–15,301`，地板誤收數 `0`），並渲染目視確認 `admin` 與 `class` 原地高精細合成畫面無雙重殘影與黑底斷層。
