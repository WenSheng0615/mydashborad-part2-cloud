# 手機記帳彈窗修正

- 目前狀態：已完成正式發佈；2026-11-28。以下各輪狀態為歷史紀錄。
- 基準：main d646bd6；分支 fix/mobile-money-dialogs。使用者提供正式站截圖並要求修正局部版面，沿用已授權的修正範圍。
- 問題：新增分類標籤與輸入欄太緊；日期原生控制項超出雙欄配置；鍵盤開啟時需保留可捲動範圍。
- 修改：分類欄位明確間距；交易日期獨立整列、grid 使用 minmax(0,1fr)、原生日期欄約束寬度；手機彈窗依 visualViewport 高度／偏移定位並內部捲動。既有 API 與正式資料不變。
- 相容性：WebKit 實測發現 valueAsDate 初始化拋出 InvalidStateError 並阻止分類初始化；改以本地日期年月日字串設定 value。
- 驗收：320／390／430px 欄位完整置於彈窗內；新增支出與收入分類、記一筆日期選擇與儲存可用；實際 iPhone 鍵盤開啟後可看到當前欄位並捲到操作按鈕。
- 自行檢查：Chromium 與 Windows WebKit 的手機欄位邊界檢查、390x420 縮短可視範圍檢查通過；WebKit 無初始化錯誤。縮短視窗不等於已測過 iOS 原生鍵盤。
- 預覽：https://homecloud.tailea7aa9.ts.net/static/previews/money-mobile-v4.html 。示範資料、刷新重設；沒有正式帳號與底部導覽。線上 HTML 與本機預覽內容核對通過。
- 預覽來源：主機 /home/wensheng/builds/money-mobile-v4.html；只新增容器 static/previews/money-mobile-v4.html，未更新正式頁面、映像或帳務。
- 人工驗收：尚未通過；不合併、不正式部署、不刪分支。PR 尚未建立。

## 自訂控制項修正（v5）

- 使用者要求不使用原生選單外觀；沿用同一工作分支，v4 尚未驗收。
- 記帳表單：支出／收入改並排按鈕；類別改可搜尋的自訂選擇面板；日期改自訂月曆，可跨月及回今天。原值保留於 hidden inputs，既有帳務 API 不變。
- 自訂元件使用 CSS 與原生 button／input 配合 JavaScript；不呼叫 select 或原生 date picker，文字／數字鍵盤仍由系統提供。
- 有 aria-pressed、aria-expanded、日期標籤、Escape 收合與彈窗 Tab 焦點循環。日期可用 Tab／Enter 選取，尚未實作月曆方向鍵與年份快速跳轉。
- Chromium 與 WebKit：320/390/430px 選擇類型與類別、搜尋空結果、跨月日期／回今天檢查通過；已目視 WebKit 月曆截圖。iPhone 原生鍵盤與實機操作仍待使用者驗收。
- 新測試入口：https://homecloud.tailea7aa9.ts.net/static/previews/money-mobile-v5.html 。依然使用記憶體示範資料，未部署正式帳務頁。
- 驗收重點：自訂選單外觀、類別搜尋、月曆跨月與捲動後的儲存操作。尚未合併／正式發佈。

## 浮動面板修正（v6）

- 使用者明確要求選單開啟時不要把下方表單資訊擠下去。
- 類別與日期面板改 fixed 浮層，加入遮罩、關閉按鈕與外側點擊關閉；Tab 焦點限制在已開啟的選擇面板，關閉後回到觸發按鈕。
- Chromium 與 WebKit：320/390/430px 比對開啟前後金額欄 y 座標，位移小於 1px；面板寬度不超出可視範圍；Escape 關閉通過。已目視 WebKit 畫面。
- 測試入口更新：https://homecloud.tailea7aa9.ts.net/static/previews/money-mobile-v6.html 。示範資料，未更新正式頁。
- 狀態仍待使用者驗收，未合併或正式部署。

## 人工驗收與發佈授權

- 2026-11-28 使用者針對 v6 明確回覆「測試通過，可以合併並正式部署」，驗收程式版本 a0f27a4。
- 狀態：驗收通過，準備合併發佈。前述尚未通過的紀錄為歷史狀態。
- 發佈前已驗證資料備份：focusflow-20261128-113811.db。

## 發佈完成

- 合併提交 1c12f0e，映像 focusflow-money:1c12f0e。直接合併，未建立 PR。
- 正式 HTTPS 健康檢查回應 200，容器 healthy；線上 money.css、money.js 內容與 main 相符，兩份更新模板 SHA256 與合併提交一致。
- 回復映像 focusflow-rollback:pre-money-1c12f0e；設定備份 /home/wensheng/builds/mobile-ui-override.pre-1c12f0e.yaml。
- 已刪除本機與遠端任務分支 fix/mobile-money-dialogs，保留提交歷史與驗收紀錄。
