# MCQ 練習室｜保健按摩基礎證書課程

純前端（HTML5 + CSS3 + Vanilla JS + JSON + LocalStorage）的多項選擇題練習網站。
無後端、無資料庫、無登入、無付費服務，可直接部署到 GitHub Pages。

內建題庫 **1,822 題**，涵蓋 11 個單元（職業安全及健康、解剖生理、骨骼肌肉 2a/2b/2c、中醫基礎、傷筋學、按摩禁忌、自我保健、經絡腧穴、足部反射），題型包括選擇題（含多選示範題）、是非題及配對題。

---

## 功能

| 功能 | 說明 |
|---|---|
| 練習模式 | 一次一題、即時對錯、答案解析、上一題／下一題、進度條、可隨時回看已答題目 |
| 考試模式 | 依範圍隨機抽題（10／20／30／50／全部）、考試中不顯示答案、提交後計分、逐題解析、紀錄存入歷史 |
| 範圍篩選 | 按 **單元**（11 個）及 **題型**（選擇／是非／配對）篩選，練習與考試各自記憶範圍 |
| 錯題庫 | 答錯自動收集、顯示答錯／答對次數與「待修正／已修正」、可只溫習錯題或單獨重做 |
| 自動儲存 | 每次作答、換題、開始或提交考試即寫入 LocalStorage；重開瀏覽器自動回復 |
| 儀表板 | 題庫總數、已作答、答對、答錯、正確率、各單元進度、考試紀錄 |
| JSON 備份 | 一鍵匯出（含版本與時間戳）／匯入（驗證結構、二次確認後覆蓋） |
| 深淺色 | 跟隨系統／淺色／深色，選擇會記住 |
| 手機優先 | 底部導覽、大按鈕、安全區（safe-area）支援、桌機自動改為頂部導覽 |
| 鍵盤操作 | ←／→ 換題、1–6 選答案、Enter 確認多選、Esc 關閉對話框 |

---

## 檔案結構

~~~
index.html        版面骨架（儀表板／練習／考試／成績／錯題／設定）
style.css         設計系統：CSS 變數、深淺色、響應式、動畫
app.js            全部邏輯：載入題庫、狀態管理、批改、儲存、備份、路由
questions.json    題庫（1,822 題，JSON）
README.md         本文件
~~~

---

## 快速開始（本機）

因為瀏覽器基於安全理由會封鎖 `file://` 讀取 JSON，請用任何靜態伺服器開啟：

~~~bash
# Python 3（幾乎所有系統內建）
python -m http.server 8000
# 然後開啟 http://localhost:8000

# 或 Node.js
npx serve .
~~~

首次開啟時，題庫會由 `questions.json` 載入；之後所有作答進度都存在你自己的瀏覽器。

---

## 部署到 GitHub Pages（免費）

1. 在 GitHub 建立新 repository，例如 `mcq-practice`。
2. 把本資料夾的 5 個檔案（index.html、style.css、app.js、questions.json、README.md）上傳到 repository 根目錄。
   ~~~bash
   git init
   git add .
   git commit -m "init mcq practice"
   git branch -M main
   git remote add origin https://github.com/<你的帳號>/mcq-practice.git
   git push -u origin main
   ~~~
3. 到 repository 的 **Settings → Pages**：
   - Source 選 **Deploy from a branch**
   - Branch 選 **main**、資料夾選 **/ (root)**，按 Save。
4. 約 1 分鐘後即可用 `https://<你的帳號>.github.io/mcq-practice/` 開啟。

> 若使用 Project Pages（子路徑），所有資源都是相對路徑，無需修改程式碼。
> 更新題庫時只需替換 `questions.json` 再 push，重新整理頁面即生效（瀏覽器可能快取，可加 `?v=2` 或強制重新整理）。

---

## 題庫格式（questions.json）

~~~json
{
  "meta": {
    "title": "保健按摩基礎證書課程　MCQ 練習題庫",
    "version": "1.0",
    "count": 1822,
    "units": [{ "code": "U01", "name": "單元一　職業安全及健康" }],
    "types": { "mcq": "單項／多項選擇題", "tf": "是非題", "match": "配對題" }
  },
  "questions": [
    {
      "id": "U03-MCQ-012",
      "unitCode": "U03",
      "unit": "單元二　骨骼肌肉基本概念（2a）",
      "category": "單元二　骨骼肌肉基本概念（2a）",
      "type": "mcq",
      "stem": "成人全身有骨＿＿＿塊。",
      "options": ["206", "106", "306", "226"],
      "answer": [0],
      "explanation": "筆記依據：成人全身有骨206塊。",
      "tag": "題庫擴充",
      "multi": false
    }
  ]
}
~~~

### 欄位說明

| 欄位 | 必填 | 說明 |
|---|---|---|
| `id` | ✅ | 全題庫唯一，不可重複。建議 `單元-題型-序號` |
| `unitCode` | ✅ | 對應 `meta.units[].code`，用於單元篩選與進度統計 |
| `unit` | ✅ | 顯示用單元名稱（含全角空白的分隔） |
| `category` | 建議 | 分類統計用，通常等於 `unit` |
| `type` | ✅ | `mcq`／`tf`／`match`，決定題型篩選按鈕 |
| `stem` | ✅ | 題幹（可用 `＿＿＿` 表示空格） |
| `options` | ✅ | 選項陣列；選擇題 4 個、是非題 2 個、配對題 6 個 |
| `answer` | ✅ | 正確選項索引陣列，如 `[0]`；多選如 `[0,1,2]` |
| `explanation` | 選填 | 答案解析，練習與考後檢討時顯示 |
| `multi` | 選填 | `true` 時介面顯示「多選」並要求按「確認答案」 |
| `tag` | 選填 | 題目來源標籤（精編／題庫擴充／穴位表…） |
| `group` | 選填 | 配對題組號（同一組共用選項） |

### 新增題目

1. 用任何編輯器開啟 `questions.json`。
2. 在 `questions` 陣列加入物件，確保 `id` 獨一無二、`answer` 索引不超出 `options` 範圍。
3. 把 `meta.count` 更新為實際題數（僅作顯示，不影響運作）。
4. 存檔後重新整理網頁即可。

**多選題範例**

~~~json
{
  "id": "U11-MULTI-011",
  "unitCode": "U11",
  "unit": "單元六　足部反射理論",
  "category": "單元六　足部反射理論",
  "type": "mcq",
  "stem": "下列哪些屬於足部反射區按摩的理論基礎？",
  "options": ["全息論", "循環原理", "反射原理", "五行學說"],
  "answer": [0, 1, 2],
  "explanation": "筆記：全息論、循環原理、反射原理及經絡學說。",
  "multi": true
}
~~~

**由既有題庫轉換**：本專案的 `questions.json` 由 `題庫_完整.json` 轉換而來，欄位對應為
`type`（MCQ→mcq、TF→tf、MAT→match）、`answer`（answer_index → 陣列）、`stem`→`stem`、`options`→`options`。

---

## 進度儲存與備份

- LocalStorage key：`mcq-practice-state-v1`（作答、草稿、練習位置、考試進度、考試紀錄、錯題、設定）
- 每次作答／換題／開始考試／提交考試都會即時寫入；切換分頁或重開瀏覽器會自動回復。
- `questions.json` 只會被讀取，使用者答案永遠不會覆寫題庫。

### 備份檔格式

~~~json
{
  "app": "mcq-practice-web",
  "version": 1,
  "exportedAt": "2025-01-01T12:00:00.000Z",
  "questionCount": 1822,
  "state": { "answers": {}, "practice": {}, "exams": {}, "wrong": {}, "settings": {} }
}
~~~

匯入時會檢查 `app`、`version`、`state.answers` 等欄位，並以對話框確認後才覆蓋現有資料。

---

## 資料安全與限制

- 進度只存在此瀏覽器，**不會上傳**。
- 清除瀏覽器網站資料、使用無痕模式、更換裝置或改用不同瀏覽器，都會看不到舊進度。
- 建議定期用「設定 → 匯出備份 (JSON)」保存，換裝置時在該裝置匯入。
- 若 LocalStorage 內容損壞，程式會自動以空白進度啟動，並把原始字串備份到 `mcq-practice-state-v1.corrupt`，同時顯示提示。
- 匯入前會確認檔案結構；版本較新的備份會被拒絕，以免資料錯亂。

---

## 操作提示

- 練習頁上方「範圍」可選擇單元與題型，套用後會由該範圍第一題開始。
- 已作答的題目再進入時會直接顯示上次的答案與解析，方便覆習。
- 考試中可隨時用「答題卡」跳題；提交前若有未答題目會再次確認。
- 錯題庫中「單獨練習」只練該題；「開始溫習錯題」按最近答錯時間排序。

---

## 瀏覽器支援

Chrome／Edge／Safari（iOS 15+）／Firefox 最新兩個版本。使用 `color-mix()` 與 CSS 變數，較舊瀏覽器只會影響部分顏色層次，功能不受影響。

---

## 授權

題目內容依課堂筆記整理，僅供個人溫習使用；程式碼可自由修改作個人用途。
