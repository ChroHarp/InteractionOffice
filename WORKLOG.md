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

---

## 2026-12-16｜Phase 6｜轉型「奇幻遺跡環廊」HD-2D 橫向捲動導覽

### 設計與技術重構

1. **雙層 HD-2D 混合像素舞台架構（[src/stage-renderer.js](./src/stage-renderer.js)、[src/world-config.js](./src/world-config.js)）**
   - 參考 Game DNA 橫向敘事舞台概念，將原本單一 3D Splat 房間改造成鎖定 `480×270` 虛擬解析度的**環狀奇幻遺跡長廊**（`RING_LEN = 7680`，`STOP_SPACING = 960` 精確對齊 `480px` 無縫通道底圖週期）。
   - **底層像素畫布（`#pixel-stage`）**：停用抗鋸齒（`image-rendering: pixelated`），依序繪製相位鎖定的無縫青苔石磚松林通道（`corridor-ruins.png`）、`18px` 重疊跨接縫延展的入口松林（`bridge-hero-right.png`）、8 座羽化融合的一體化站點場景，以及 5 幀同腳底基線提燈旅人主角（`hero-sheet.png`：第 0 幀落地待機＋第 1–4 幀交替步行，搭配雙層接地陰影穩踩於 `GROUND_Y = 237`）。
   - **上層高解析度光影層（`#post-stage`）**：依站點平滑過渡環境色溫、疊加點光源柔和 Bloom 光暈與局部光源微塵（僅於燈籠、桌燈、爐火與主角提燈周圍飄動）。

2. **一體化場景生成與無縫處理（[scripts/process-ruins-assets.py](./scripts/process-ruins-assets.py)）**
   - 透過 Codex ImageGen 以 `corridor-ruins.png` 為地面與像素密度基準，產出比例統一的 8 座遺跡站點場景（`assets/ruins/scene-*.png`）：
     - `00` 星火石門（保留原盤根老橡樹與石門營火，向右延展無石牆遮擋的開闊松林）
     - `01` 星紋書記亭（行政業務：滿格卷軸櫃、成疊帳冊與檔案木箱）
     - `02` 巨架圖書遺跡（互動教具與遊戲：挑高古書架與前景棋盤）
     - `03` 群星觀測遺跡（數學與研究工具：星象儀與幾何石碑群）
     - `04` 徽章石碑聖壇（班級系統：翠綠掛旗、榮譽石碑與公佈欄）
     - `05` 以太魔導實驗室（AI 教學與備課：挑高三拱門、浮空星雲水晶核心與多層鍊金工作台）
     - `06` 古齒輪水車遺構（自動化與開發工具：黃銅齒輪與乙太導流管線）
     - `07` 地火鍛造石窟（硬體與 3D 設計：石爐熔爐、鐵砧與多面體設計桌）

3. **各站點專屬克制微特效（[src/scene-fx.js](./src/scene-fx.js)）**
   - 依實測像素座標為 8 站打造專屬微動態並移除全域飄散粒子：
     - `00`：石灶低矮餘火＋微升火星、老橡樹旁 7 點綠色螢火蟲
     - `01`：桌燈與壁燈柔和明暗呼吸
     - `02`：棋盤上自動抬起滑步的像素棋子＋吊燈下方微塵
     - `03`：斜射星象儀的柔和月光束＋左右石碑青藍幾何刻紋螢光
     - `04`：兩面翠綠掛旗尾端微風輕擺＋壁燈明暗變化
     - `05`：鍊金燒瓶／水晶簇微光與氣泡＋水晶核心下方地板紫色發光符文
     - `06`：水平與垂直玻璃導流管內的青白電流脈衝
     - `07`：嚴格裁切於半圓石爐拱口內的低矮爐焰與微升火星

4. **無限環狀運鏡與石刻古銅 UI（[src/director.js](./src/director.js)、[index.html](./index.html)、[styles/main.css](./styles/main.css)、[src/app.js](./src/app.js)）**
   - 建立 3 圈無限滾動緩衝區（`LAP_SCROLL_PX = 9600`），走過第 `07` 站可無縫繞回 `00` 星火石門（反向亦然）；支援滑鼠滾輪、鍵盤 `←` / `→` / `A` / `D` 漫步、`0`–`7` / `Home` 瞬移，以及點擊底部導航列時鏡頭依最短弧線快速到位、主角再從場外走入定點。
   - 採用 `Cinzel` + `Noto Serif TC` 襯線排版與半透明黑曜石／古銅金雙框浮動面板（雙欄寬度），支援滑鼠移入（hover）面板直接以滾輪瀏覽全部卡片而不牽動背景舞台，並完整保留 42 項專案的 `<dialog id="project-dialog">` 詳情彈窗與 `📋 列表檢視` 搜尋功能。

### 驗證結果
- 於 `http://127.0.0.1:4173/`（`1280×720`）完成瀏覽器實測：Console 0 錯誤，所有靜態資源與 `assets/ruins/*.png`（11 張）皆為 HTTP 200。
- 已實測確認雙向環狀接續（`07 ↔ 00`）、入口大樹無接縫延展、主角落地步行與待機零漂浮、半透明雙欄面板 hover 內部滾輪捲動、以及 8 站微特效精準貼合場景。

---

## 2026-12-30｜Phase 7｜無穿模環廊串聯、風格統一火焰與 WebGL2 即時法線打光（方案 B）

### 根因與升級項目

1. **消除場景串聯穿模（[scripts/process-ruins-assets.py](./scripts/process-ruins-assets.py)）**
   - 原背景 `corridor-ruins.png` 兩側帶有高聳石拱與燈柱，導致各站點羽化過渡時出現雙重殘影與穿模。
   - 透過 Codex CLI (`codex exec`) 參考原像素比例與石磚高度生成**開闊無石拱的無縫松林通道** `assets/ruins/corridor-forest.png`（水平接縫均值差 `4.67`），並以 `harmonize_corridor_sky()` 調和深藍夜空與各站點色溫。
   - 將場景羽化寬度調整為 `FEATHER_W = 52px`（保留 `scene-hero` 右側 `18px` 銜接 `bridge-hero-right.png`），新增 `build_full_ring_seams()` 輸出 8 段完整環狀轉場診斷圖 `assets/ruins/raw/_full_ring_seams.png`。

2. **統一火焰風格與筆觸（[src/scene-fx.js](./src/scene-fx.js)）**
   - 透過 Codex CLI (`codex exec`) 重繪 **6 幀柔和油畫像素風營火序列** `assets/ruins/hero-fire-sheet.png`（`192×32`，奶油金／琥珀／鏽橘漸層，無刺眼深紅描邊），並於 `process_hero_fire_sheet()` 加上洋紅去溢色與暖色調鎖定。
   - 重寫 `_drawHardwareFurnaceFire()`，移除僵硬的 1px 垂直條狀火柱，改為裁切於石爐拱口內的 5 束有機搖曳火舌與柔和餘燼。

3. **WebGL2 HD-2D 即時法線／材質打光引擎（[scripts/generate-hd2d-maps.py](./scripts/generate-hd2d-maps.py)、[src/hd2d-gl.js](./src/hd2d-gl.js)、[src/stage-renderer.js](./src/stage-renderer.js)）**
   - 新增 `npm run build:maps`（`scripts/generate-hd2d-maps.py`），為 `corridor-forest`、`bridge-hero-right` 與 8 座站點產出 20 張像素對齊的 `-normal.png`（多尺度切線空間法線，含石磚向上傾斜）與 `-mat.png`（`R`：夜空排除遮罩避免燈光沖淡星空、`G`：黃銅／水晶／濕石高光、`B`：自發光核心遮罩）。
   - 新增 `src/hd2d-gl.js`（`Hd2dRelighter` WebGL2 著色器）：支援最多 16 盞即時 3D 點光源、Lambert 漫反射、Blinn-Phong 高光與夜空遮罩，並保留無 WebGL2 時自動降回 2D Canvas 的機制。
   - 升級 `src/stage-renderer.js` 同步繪製 Albedo / Normal / Material 三組離屏緩衝，接入主角手提黃銅提燈、營火／熔爐動態閃爍光源，大幅收斂 `#post-stage` 2D 放射光暈半徑與透明度（消除平面貼圖感），並於通道中點新增 `1.15x` 前景視差石影與薄霧。

### 驗證結果
- `node --check` 通過 `src/hd2d-gl.js`、`src/stage-renderer.js`、`src/scene-fx.js`、`src/world-config.js`、`src/app.js`；`assets/ruins/maps/` 共產出 `20` 張法線與材質圖。
- 視覺檢視 `assets/ruins/raw/_full_ring_seams.png`、`assets/ruins/hero-fire-sheet.png`、`scene-hero-mat.png`、`scene-ai-mat.png` 確認 8 段環廊零穿模、火焰配色一致、夜空遮罩無水平硬邊且星雲水晶未被誤遮。
- 瀏覽器實機驗證（`http://127.0.0.1:4173/`、`1280×720`）：50 筆請求全數 HTTP 200、Console 0 錯誤，已確認 Stop `00`、`00→01`、`05`、`07` 與 `07→00` 接縫（`final_step_18.png`）畫面平順且具真實法線受光層次。

---

## 2026-12-30｜Phase 7.5｜方案 A 主角動態升級與 8 段暖石交錯環廊過渡橋

### 已完成項目

1. **主角動態升級（方案 A）與防覆蓋保護（[scripts/process-hero-sheets.py](./scripts/process-hero-sheets.py)、[src/stage-renderer.js](./src/stage-renderer.js)）**
   - 還原先前被覆蓋的對齊版 `assets/ruins/hero-sheet.png`，並於 `scripts/process-ruins-assets.py` 將 `process_hero_sheet()` 改為需明確傳入 `--hero` 才執行。
   - 透過 `codex exec` 產出並完成去溢色與腳底基線鎖定：
     - `assets/ruins/hero-idle-sheet.png`（`384×64`，6 幀，`jitter=0px`，含衣角微飄、提燈輕晃與眨眼）。
     - `assets/ruins/hero-walk-sheet.png`（`512×64`，8 幀，`jitter=2px`，平順步態）。
   - 依使用者回饋將待機呼吸週期拉長為 **`3.8s`**（平靜站姿停留較久，眨眼約每兩次呼吸出現一次 `0.2s`），消除急促聳肩感。

2. **8 段交錯環廊與暖灰石板頭尾對齊過渡橋（[scripts/prepare-pilot-bridge.py](./scripts/prepare-pilot-bridge.py)、[scripts/process-ruins-assets.py](./scripts/process-ruins-assets.py)、[src/world-config.js](./src/world-config.js)）**
   - 修正早期冷藍 `corridor-forest.png` 導致的石板跳色與天空色偏：
     - **`02→03`、`04→05`、`06→07`**：保留結構與色溫已完美對齊的 `corridor-ruins.png` 古石拱迴廊（含兩盞懸掛燈籠動態光源）。
     - **`00→01`、`01→02`、`03→04`、`05→06`、`07→00`**：建立 `v2` 鎖定模板（左 64px 銜接前站尾端、右 64px 銜接後站頭端、底部 `y=214..270` 鎖死 `corridor-ruins.png` 中央無燈斑暖灰苔石地板），以 `corridor-ruins.png` 的灰藍雲霧夜空與高大松樹比例透過 `codex exec` 重繪 5 段各具特色的過渡景觀（大樹延伸、書記亭石欄、星碑霧林、幽靜林間水池、倒伏斷柱苔坡）。
   - 於 `process_bridges()` 內整合 `88px` 寬幅暖石亮度平滑銜接與 `6px` 磚縫軟交錯，並重烘全部 **15 組**（`30` 張）HD-2D 法線／材質貼圖（`assets/ruins/maps/`）。
   - 修正 `src/stage-renderer.js` 中重複誤植在 `scaleX` 宣告前的 `visibleGaps` 迴圈，徹底消除經過 `corridor-ruins` 段落時的 `ReferenceError` 卡死問題。

### 驗證結果
- **色溫與接縫實測**：5 座森林過渡橋夜空統一落於 `[45–49, 65–71, 105–118]`（對應 `corridor-ruins [48, 68, 109]`）、暖石地面 `[111, 113, 93]`（對應 `corridor-ruins [123, 117, 90]`），左右接縫步差 `1.40–3.06`；目視確認 `assets/ruins/raw/_full_ring_seams.png` 全環廊 8 段連戲自然。
- **瀏覽器實機驗證（`http://127.0.0.1:4173/`、`1280×720`）**：Console `0` 錯誤、全數資源 HTTP `200`（無 404），`00→01`、`03→04`、`05→06`、`07→00`（`final_step_19.png`）皆平順無穿模。

---

## 2026-12-30｜Phase 7.6｜跨接縫實繪（0px 羽化／零模糊）與星空／提燈世界座標粒子修正

### 已完成項目

1. **星空與提燈粒子運動修正（[src/stage-renderer.js](./src/stage-renderer.js)）**
   - 移除原本以 `0.15x` 視差橫向滑動的 42 顆程式化星空點（避免造成「天上的星星跟著人飄」的違和感），讓夜空星點 100% 鎖定於手繪背景圖層。
   - 將主角手提黃銅提燈的微粒改為真實**世界座標拖尾粒子池**（`this.heroLanternMotes`）：於提燈世界位置產生，依時間自然緩慢上升並滯後於行走中的主角身後飄散。

2. **10 處過渡橋接縫全數改為「跨接縫置中實繪＋`0px` 羽化切回」（[scripts/pilot-seam-00-01.py](./scripts/pilot-seam-00-01.py)、[scripts/inpaint-all-seams.py](./scripts/inpaint-all-seams.py)、[scripts/process-ruins-assets.py](./scripts/process-ruins-assets.py)）**
   - 徹底廢除先前導致模糊帶、鏡像鬼影與刀切線的高斯交錯與羽化做法。
   - 針對 5 座森林過渡橋的左右共 **10 處**接縫（`00-01-L/R`、`01-02-L/R`、`03-04-L/R`、`05-06-L/R`、`07-00-L/R`），將接縫兩側各 `240px` 拼成 `480×270` 畫布（接縫置於 `x=240`），透過 `codex exec` 直接跨接縫實繪鋭利 1px 像素畫（嚴禁高斯模糊／鏡像），並以動態規劃像素邊界對齊後從 `x=240` 原封不動切回兩張圖（**`alpha = 255`、`0px` 羽化**），搭配 `corridor-ruins.png` 完整 `480px` 相位鎖定暖石地板。
   - 更新 `process-ruins-assets.py` 設定 `FEATHER_W = 0`（僅保留 `corridor-ruins.png` 鄰接的 6 條邊為 `36px` 羽化），並重烘全部 **15 組** HD-2D 法線／材質貼圖。

### 驗證結果
- **4× 最近鄰放大檢視**（`assets/ruins/raw/_seam_zoom_qa.png`）：全部 10 處接縫的樹枝、樹葉、石拱、蕨類、水晶、山坡樹根與底部石磚皆銳利連續，零模糊帶、零切線、零鏡像殘影。
- **瀏覽器實機驗證（`http://127.0.0.1:4173/`、`1280×720`）**：`50/50` 請求 HTTP `200`、Console `0` 錯誤，確認夜空星點鎖定無飄移、提燈粒子依世界座標自然拖尾，且 `00→01`（`final_step_46.png`）、`01→02`、`05-06-L` 接縫皆銳利連戲。

---

## 2026-12-30｜Phase 7.7｜第 05 站（以太魔導實驗室）大範圍動態光影與背景體積光束

### 已完成項目

1. **大範圍 WebGL2 法線貼圖動態光影（[src/stage-renderer.js](./src/stage-renderer.js)）**
   - 新增與背景光束同步的慢速魔導雙波：`aiChroma`（`~8.4s` 奧術紫 `#b26eff` ↔ 星界青 `#4ce8ff` 漸變）與 `aiSurge`（`~6.2s` 能量潮汐脈動）。
   - 靠近第 05 站（`STOP_SPACING * 0.75` 內）時平滑調變整體環境色調（`ambientTint`），讓整座石室隨能量週期緩緩呼吸。
   - 強化中央星象球光源（半徑 `195–240px`、色相隨 `aiChroma` 流動、同步更新上層 bloom 色澤），並新增兩道大範圍掃掠動態光源：
     - **頂拱掃掠光源**（`dx: 52 ± 105`，`radius: 245`，採互補色相於左右哥德石拱與柱面拉出立體光影）。
     - **地面符文仰光**（`dx: 48, dy: 202`，`radius: 165–197`，由下而上照亮石磚地面與鍊金書案）。

2. **動態背景體積光束與符文同步（[src/scene-fx.js](./src/scene-fx.js)）**
   - 於 `drawPostEffects`（繪製於主角層後方）加入 **5 道雙層羽化動態體積光束**（外層柔和光紗＋內層核心光柱）：
     - 中央拱門 3 道斜射主光柱（主星雲光柱、反擺互補色光柱、貫穿星象球的核心細光）隨時間慢速擺動與呼吸。
     - 左右兩側哥德拱窗 2 道輔助側光（左側維持低透明度確保工具卡片清晰可讀）。
   - 加入星象球大型柔光日暈、中央地面符文反射光暈，以及 **14 顆**於中央光柱內緩慢上升的星塵微粒。
   - `_drawAiPotionsAndRunes()` 內的地面符文像素波紋同步 `aiChroma` 紫↔青變色與 `aiSurge` 亮度起伏。

### 驗證結果
- **語法檢查**：`node --check src/stage-renderer.js` 與 `node --check src/scene-fx.js` 皆通過（`EXIT=0`）。
- **瀏覽器實機驗證（`http://127.0.0.1:4173/`、`1280×720`，停靠第 05 站連拍 3 幀）**：
  - Console `0` 錯誤，WebGL2 relighter 正常運作無 fallback 警告。
  - 確認 3 幀之間（間隔 `2.5s`、`3s`）哥德石拱、柱面與濕潤石磚地面呈現明顯大範圍紫↔青光影變化，中央體積光束平順左右掃掠（`final_step_4.png`）。
  - 主角清晰位於光束前方，左側 `05 · 以太魔導實驗室 · 5 項工具` 面板高對比可讀。

---

## 2026-12-30｜Phase 7.8｜修復切換房間時的明顯卡頓與閃動

### 問題根因與已套用修正

1. **遠距瞬移閃動／相鄰滑行過急（[src/director.js](./src/director.js)）**
   - 原本跨多站瞬移會在 `0.46s` 內以約 `10,000 px/s` 高速掃過中間所有房間，造成強烈的光影頻閃。
   - **相鄰站點（`<= STOP_SPACING * 1.15`）**：維持單橋滑行，改用 **`0.62s` `easeInOutCubic`** 平順緩入緩出。
   - **遠距跨站（≥2 站）**：新增 **`FADE_WARP`** 暮色遮罩轉場（淡出 `0.16s` → 遮罩全暗期間切換座標並就位 → 淡入 `0.22s` 並同步讓主角步入畫面），徹底消除中間房間閃過。

2. **WebGL2 每幀重新配置紋理（[src/hd2d-gl.js](./src/hd2d-gl.js)）**
   - 追蹤 `this._texW`／`this._texH`，僅於尺寸改變時呼叫 `gl.texImage2D()`，其餘幀改用 `gl.texSubImage2D()` 原地更新三張 G-buffer 紋理，消除每幀重複配置開銷。

3. **PNG 預解碼與快取預熱（[src/stage-renderer.js](./src/stage-renderer.js)、[src/scene-fx.js](./src/scene-fx.js)）**
   - `_loadImg()`／`_loadImgCached()` 內改於 `img.decode()` 完成後才將圖片放入繪圖快取，避免首次進視野時主執行緒同步解碼掉幀。
   - 新增 `SceneFx.prewarmStop(stopId, img)`，於 `math` 與 `ai` 場景載入後透過 `setTimeout(..., 0)` 非同步預熱 `getImageData()` 像素快取，避免切房瞬間卡頓。
   - 於 `#post-stage` 暗角之後繪製 `director.warpFade` 暮色遮罩。

4. **預建面板快取與 GPU 合成層動畫（[src/app.js](./src/app.js)、[styles/main.css](./styles/main.css)）**
   - 移除每幀寫入 `document.documentElement` 的 `--shade` CSS 變數（原本會使整份 DOM 失效重算樣式），並移除 `.stage-shade`／`.stop-panel` 上與 60fps JS 動畫衝突的 CSS `transition`。
   - 改於 `init()` 一次性透過 `prebuildStopPanels()` 預建所有站點的面板 DOM 與事件監聽，切房時僅以 `panel.replaceChildren(cached.node)` 交換快取節點（零 `innerHTML` 重建）。
   - 改以 `visibility: hidden`（`.is-hidden`）取代每次進出場切換 `hidden`（`display: none`），並直接以 `style.opacity`＋`translate3d(...)`（搭配 `will-change`）驅動平滑淡入淡出。

### 驗證結果
- **語法檢查**：`director.js`、`hd2d-gl.js`、`stage-renderer.js`、`scene-fx.js`、`app.js` 全數通過 `node --check`（`ALL_OK`）。
- **瀏覽器實機驗證（`http://127.0.0.1:4173/`、`1280×720`）**：
  - Console 與 WebGL `0` 錯誤（無 `INVALID_OPERATION` 等警告）。
  - 遠距轉場（`0→5`、`5→2`、`2→7`、`7→0`）皆平滑經由暮色遮罩淡出淡入，無中間房間閃動。
  - 相鄰切換（`5→6`、`6→5`）於單一松林橋面緩入緩出平順滑行。
  - 第 05 站移入滾輪捲動、點擊 `TaianeseReading` 開啟 `dialog` 及按 `ESC` 關閉焦點返回皆正常（見 `final_step_38.png`）。
  - 註：瀏覽器沙盒不支援 `page.evaluate`，故未能在沙盒內注入取得 `rAF` 數值遙測（`maxDt`/`p95Dt`）。

---

## 2026-12-30｜Phase 7.9｜第 05 站改為「中央魔法球流動光線＋周遭明暗不定動態照明」

### 已完成項目

1. **中央魔法球多頻非均勻光通量與雙環流照明（[src/stage-renderer.js](./src/stage-renderer.js)）**
   - 依使用者回饋移除規則弦波的頂拱掃掠與地面仰光，改為由中央魔法球（`dx: 52, dy: 108`）發出的多頻非均勻光通量（`aiFlux`／`aiSurge`）驅動整體環境色溫（`targetA: 0.08–0.24`）與中央核心光半徑／強度（`radius: 175–270px`、`intensity: 0.48–1.46`）。
   - 新增 **2 顆圍繞魔法球不規則游移的光瓣光源**（反向軌道＋獨立明暗波動），實際透過 WebGL2 法線貼圖掃過左右哥德石拱、柱面、魔法書、鍊金工作台與潮濕石磚地面。
   - 同步將中央球體上層 bloom 強度改由 `0.55 + 0.75 * aiSurge` 驅動，確保光暈與石材反射一致呼吸。

2. **移除外部天光柱，改為球體放射光紋、漣漪、環流絲帶與球內星雲渦流（[src/scene-fx.js](./src/scene-fx.js)）**
   - 完整移除原本由畫面上方斜射入室的 5 道外部光柱（`drawShaft`）。
   - 於 `drawPostEffects` 以魔法球中心向外繪製（皆在主角後方）：
     - **8 道不規則明暗放射光線**（雙層柔邊徑向漸層扇形，獨立頻率忽明忽暗，並對左上 UI 面板方向自動衰減）。
     - **2 圈向外擴散的柔光能量漣漪**。
     - **球體雙層柔光日暈與核心光環**。
     - **3 條沿黃銅渾天儀軌道緩慢進動的發光能量絲帶**。
     - **14 顆自球緣沿螺旋向外飄散的微粒**，以及隨 `surge` 聯動呼吸的地面符文／燒瓶／書本反射光暈。
   - 於像素層 `_drawAiPotionsAndRunes()` 內新增 **3 道嚴格裁切於球體半徑 `r <= 20px` 內的旋轉星雲渦流像素**，並同步調整地面符文像素波紋跟隨 `aiChroma`／`aiSurge`。

### 驗證結果
- **語法檢查**：`node --check src/stage-renderer.js` 與 `node --check src/scene-fx.js` 通過（`EXIT=0`）。
- **瀏覽器實機驗證（`http://127.0.0.1:4173/`、`1280×720`，停靠第 05 站連拍 3 幀）**：
  - Console 與 WebGL **0 錯誤**。
  - 確認外部斜射光柱已完全移除，所有光線皆自中央魔法球向外柔和流動，無生硬輻射線或幾何尖角（見 `final_step_8.png`）。
  - 3 幀之間可見魔法球核心、哥德石拱、魔法書、鍊金燒瓶與石磚地面呈現自然柔和的紫↔青明暗波動；單張靜態圖中的放射光紋與漣漪偏霧感柔和，後續若需更強烈對比可再提高透明度與脈動振幅。
  - 主角清晰位於光效前方，左側 `05 · 以太魔導實驗室 · 5 項工具` 面板高對比可讀。

---

## 2026-12-30｜Phase 7.10｜第 05 站中央魔法球「游離光線 3D 前後繞行圖層」

### 已完成項目

1. **球體精確幾何量測（`assets/ruins/scene-ai.png`）**
   - 實測魔法球球心為 `dx = 51`（`x = 291`）、`dy = 106`，球體外緣遮蔽半徑為 `r = 25.5` 虛擬像素，並同步更新球內星雲渦流像素裁切半徑為 `r <= 22`。

2. **三段式 3D 前後深度排序渲染（[src/scene-fx.js](./src/scene-fx.js)）**
   - 新增 **4 條傾斜 3D 橢圓軌道漸細彗尾光帶**（`rx: 36–64`，全數嚴格大於球體遮蔽半徑 `25.5`，確保 `sin(θ) = 0` 的前後切換位於球體外側無接縫）與 **16 顆 3D 繞行游離微粒**（`rx: 32–68`）。
   - 於 `drawPostEffects`（皆在主角層後方）拆分為嚴格三段繪製順序：
     - **Pass 1 — 球體後方（`'evenodd'` 反向圓形裁切 `orbClipR = 25.5`）**：8 道放射光紋、2 圈擴散漣漪，以及 4 條光帶與 16 顆微粒的後半圈（`sin(θ) < 0`，降低亮度至 `0.52×`、線寬 `0.72×`）。
     - **Pass 2 — 球體日暈與周遭反射光（無裁切）**：球體雙層柔光日暈、地面符文與鍊金書案光暈。
     - **Pass 3 — 球體前方（無裁切）**：4 條光帶與 16 顆微粒的前半圈（`sin(θ) >= 0`，完整亮度／線寬，前段微粒附帶柔光暈），呈現清楚的立體環繞景深。

### 驗證結果
- **語法檢查**：`node --check src/scene-fx.js` 通過（`EXIT=0`）。
- **瀏覽器實機驗證（`http://127.0.0.1:4173/`、`1280×720`，停靠第 05 站連拍 3 幀）**：
  - Console 與 WebGL **0 錯誤**。
  - `'evenodd'` 圓形遮蔽邊界精準貼合手繪魔法球外緣，無錯位縫隙、黑圈或切邊破綻。
  - 明確呈現青藍／紫韻漸細光帶從球體前方亮麗掃過、轉至後半圈後乾淨藏入球體後方的 3D 繞行層次（見 `final_step_4.png`）。
  - 主角清晰位於光效前方，左側 `05 · 以太魔導實驗室 · 5 項工具` 面板維持高對比可讀。

---

## 2026-12-31｜Phase 7.11｜消除浮動面板出現前的輕微卡頓

### 問題根因與已套用修正

1. **移除每幀動態 GPU `backdrop-filter` 回讀開銷（[styles/main.css](./styles/main.css)）**
   - 浮動面板原本在 60fps WebGL2＋2D 雙畫布上方套用 `backdrop-filter: blur(7px)`，每次由 `visibility: hidden` 切換為顯示時會觸發瀏覽器重新配置即時模糊回讀管線，造成面板出現前的短暫停頓。
   - 移除 `.stop-panel.is-hero`／`.stop-panel.is-category` 的 `backdrop-filter`，並將暗石底色略為加深為 `linear-gradient(165deg, rgba(12, 16, 28, 0.84) 0%, rgba(7, 10, 19, 0.90) 100%)`，保留銳利高對比質感與黃銅鑲邊。

2. **8 座站點面板一次性常駐掛載於 CSS Grid 同格堆疊（[src/app.js](./src/app.js)、[styles/main.css](./styles/main.css)）**
   - 將 `.stop-overlay` 改為 `display: grid`、所有 `.stop-panel` 共用 `grid-area: 1 / 1` 並加上 `contain: layout style paint`。
   - 初始化時透過 `prebuildStopPanels()` 一次性建立並常駐掛載全部 **8 個** `<section class="stop-panel">`，各自預先綁定 `--stop-accent` 與閉包式滾輪事件。
   - 切房時**不再執行 `replaceChildren()`、不切換 `is-hero`／`is-category`、不重設樣式變數**，僅透過 GPU 合成屬性 `opacity`／`translate3d(...)` 與 `.is-hidden` 切換顯示狀態；`scrollTop = 0` 亦僅於面板完全隱藏時重設。

### 驗證結果
- **語法檢查**：`node --check src/app.js` 通過（`EXIT=0`）。
- **瀏覽器實機驗證（`http://127.0.0.1:4173/`、`1280×720`）**：
  - Console 與 WebGL **0 錯誤**。
  - 逐站檢查 `00`–`07`（含 `0→5→6→2→5→0` 與 `1, 3, 4, 7`），確認 `<main>` 常駐 8 個面板且任何時刻**僅顯示 1 個面板**，全部對齊於左上同格（`x = 36.55px`），零殘影或錯位（見 `final_step_18.png`）。
  - 移除 `backdrop-filter` 後面板反而更銳利清晰；第 05 站移入滾輪捲動、開啟 `TaianeseReading` 詳情視窗與按 `ESC` 關閉焦點返回皆正常。

---

## 2026-12-31｜同步 Notion 開發專案目錄（42 → 53 項公開專案）

### 已完成項目
1. **比對 Notion「開發專案目錄」**：共 58 筆資料，既有 42 筆皆無欄位差異；5 筆標記為 `不公開` 維持排除；新增 **11 筆公開專案**並逐頁擷取完整簡介、使用方式、分類與連結，寫入 [data/projects.json](./data/projects.json)。
   - **互動教具與遊戲**（`11 → 12`）：`6Stars-Puzzle（六角星立體動物拼圖）`
   - **數學與研究工具**（`11 → 13`）：`虛式茈（Three.js 參數化 3D 模型）`、`Math-Plamo（數學普拉模）`
   - **班級系統**（`8 → 10`）：`Paxlet（課堂互動回應牆）`、`平興數理資優班十週年招生簡報（2027 去識別版）`
   - **AI 教學與備課**（`5 → 8`）：`SEL 光影奇航｜教師分享版互動簡報`、`GroupEdit（資優數學教材編輯社群）`、`AI-Reserch-Guidence（AI 在獨立研究指導中的應用）`
   - **自動化與開發工具**（`4 → 5`）：`InteractionOffice（HD-2D 沉浸式互動辦公室）`
   - **硬體與 3D 設計**（`1 → 3`）：`Grayscale23D（灰階浮雕 3D 生成器）`、`Fusion 360 與 3D 列印實作講義（最新修訂版）`
2. **同步更新計數與動態化**：更新 [data/categories.json](./data/categories.json)、[index.html](./index.html)、[src/world-config.js](./src/world-config.js) 與 [package.json](./package.json) 之總數（`42 → 53`），並將 [src/app.js](./src/app.js) 入口面板敘述改為動態讀取 `state.categories.length` 與 `state.projects.length`。

### 驗證結果
- `node --check` 通過 `src/app.js`、`src/world-config.js`。
- JSON schema 與數量驗證通過（`DATA_OK { projects: 53, categories: 7, sum: 53 }`，無重複 ID、無缺漏欄位、無未知分類）。
