# 手機雲端硬碟排版

- 目前狀態：已完成正式發佈，2026-12-03。下方各輪狀態為歷史紀錄。
- 使用者確認：精簡工具列、手機預設列表、保留縮小的網格、位置中文化。
- 基準 main fb02438；分支 fix/mobile-drive-layout。
- 範圍：Drive 前端版面與操作入口，不修改 Google 權限、後端 API、資料儲存或其他 App。
- 實作：搜尋一列；類型與排序自訂選單、列表／網格切換、更多操作一列。手機列表列高約 68px，網格卡片約 116px；所有類型、排序、移動、上傳、重新整理均保留。
- 手機單擊資料夾進入、上一層返回；路徑顯示中文名稱串接。檔案旁 ⋯ 開啟詳細預覽及既有操作；桌面保留側欄。檔案預覽可 Escape 關閉及循環鍵盤焦點。
- 測試入口：https://homecloud.tailea7aa9.ts.net/static/previews/drive-mobile-v1.html
- 預覽限制：示範檔案與本機 SVG 圖示，不連接真實 Google Drive；移動／刪除／上傳不變更真實資料。預覽不包含正式帳號選單與底部導覽。完整應用以模擬 Drive 讀取進行隔離測試；真實 Google 寫入未執行。
- 自行檢查：Chromium、WebKit 320/390/430/1440px 無水平溢出；列表預設、資料夾進出、篩選、搜尋空結果、網格高度與預覽關閉測試通過；已目視 WebKit 390px 截圖。線上預覽 HTML 內容核對通過。
- 驗收條件：手機工具列清楚且縮短；一屏可閱讀更多檔案；長檔名不推擠按鈕；列表／網格、資料夾返回、篩選排序與檔案操作入口可用。
- 人工驗收：尚未通過。未合併、未正式發佈；分支保留，PR 尚未建立。
- 預覽位於容器 /app/static/previews/drive-mobile-v1.html，主機來源 /home/wensheng/builds/drive-mobile-v1.html；容器重建後需重放。未替換正式 Drive 頁面或映像。

## 下拉選單修正 v2

- 使用者回報需設計下拉選單，且不要做成彈跳視窗。此為原任務驗收修正，沿用分支。
- 類型、排序、更多操作改用自訂按鈕與下方定位選單，不用原生 select、不用置中彈窗或遮罩；選中狀態有勾選。補上按鈕展開狀態、方向鍵操作、Escape 與外側點擊收合，同時只開啟一個選單。
- 下拉選單不參與列表排版；解除外層裁切避免搜尋只剩一筆時選項被截斷。
- Chromium、WebKit 320/390/430px 選單邊界、列表開啟前後 y 座標不變、排序／篩選、鍵盤與選單底部命中檢查通過；完整 browser_core.py 通過。已目視 WebKit 下拉選單。
- 新測試入口：https://homecloud.tailea7aa9.ts.net/static/previews/drive-mobile-v2.html 。仍為示範資料，不會改動真實 Google Drive。
- 人工驗收尚未通過，未合併或部署正式介面。此改動限工具列選單；主動選擇檔案預覽／移動仍使用原有詳細操作介面。

## 預覽關閉按鈕 v3（2026-11-30）

- 依使用者回饋移除可見的「關閉預覽」文字，只顯示 ×，保留 aria-label 及 44×44px 點擊範圍。
- WebKit 驗證按鈕文字、尺寸與關閉行為通過。
- 測試入口：https://homecloud.tailea7aa9.ts.net/static/previews/drive-mobile-v3.html ，線上內容核對通過。仍待驗收，未合併或正式部署。

## 搬移流程 v4（2026-11-30）

- 使用者已選定「逐層點選＋電腦拖曳」，本分支繼續修正，不代表驗收通過。
- 移除貼資料夾 ID 的欄位，改為獨立目的地瀏覽：根目錄、逐層進入、返回上一層、名稱路徑、來源／目的地摘要及「移到這裡」確認。
- 電腦細指標裝置可拖曳單一檔案／資料夾到資料夾；只預選目的地並開啟確認，沒有立即搬移。手機使用點選。禁止選擇來源本身，原位置不可重複搬移；Google Drive 仍負責實際權限與不合法目錄結構拒絕。
- 目的地讀取所有 API 分頁，新增 GET /api/drive/files 的 page_token 與 next_page_token；回傳 parents 供跨目錄搜尋的來源識別。既有移動 API 不變，無 schema／依賴變更。
- 載入失敗不可確認且提供重試；載入競態只採用最新瀏覽結果；送出期間防止重複搬移。焦點循環與 Escape 可取消（搬移送出中不允許關閉）。
- 測試：pytest priority fixes 與 legacy smoke 共 13 passed（36 個既有棄用警告）；browser_core.py 通過，移動寫入使用模擬攔截。Chromium／WebKit 逐層搬移、確認前不改動、拖曳取消、320/390/430px 邊界測試通過。目的地第二頁及讀取失敗停用確認測試通過。
- 新測試入口：https://homecloud.tailea7aa9.ts.net/static/previews/drive-mobile-v4.html 。可用示範檔案試搬移到「專題資料／報告文件」或拖曳到「暫存」，刷新會還原；真實 Google 檔案完全不變。線上預覽內容核對通過。
- 仍待人工驗收，未合併／正式部署。之後部署需一起包含 routers/drive.py 的分頁支援，不能只更新前端。

## 外部直接拖曳 v5（2026-11-30）

- 使用者明確要求在主列表／網格直接拖曳搬移，不必進移動介面；取代上一輪「拖曳後再確認」的安排。
- 電腦拖到資料夾後直接呼叫搬移，成功以短暫通知回饋，不開目的地視窗；手機與鍵盤仍可用逐層選擇方式。
- 送出中原項目顯示忙碌並防止重複請求；失敗顯示錯誤且保留原項目。成功重新讀取當前清單，清除已搬走的預覽。
- Chromium、WebKit 驗證拖曳後資料歸入目標、主列表更新、不開搬移視窗；模擬失敗與重複送出防護通過。
- 新入口：https://homecloud.tailea7aa9.ts.net/static/previews/drive-mobile-v5.html 。線上內容已核對；示範資料刷新重設。仍待驗收，未合併或正式部署。

## 手機拖移 v6（2026-11-30）

- 使用者要求手機也能拖移；沿用目前未合併的工作分支。
- 手機長按檔案 450ms 後出現拖曳提示，目標資料夾高亮；放開於資料夾直接使用與電腦相同的搬移流程，放在其他位置取消。一般先滑動超過 10px 就取消長按計時，不阻擋清單捲動。
- 補上觸控取消、多指取消、頁面隱藏／資料重新載入時清理、拖移後阻擋誤觸開啟、自動邊緣捲動與手機操作提示。保留逐層點選的替代操作。
- Chromium／WebKit 合成觸控事件檢查：長按搬移、先滑動取消長按、touchcancel 不搬移通過。Chromium 原生觸控模擬檢查：長按拖移及普通清單捲動通過。這些不等於已通過 iPhone Safari 實機手勢測試。
- 新入口：https://homecloud.tailea7aa9.ts.net/static/previews/drive-mobile-v6.html 。示範資料刷新還原，未接真實檔案；線上 HTML 核對通過。
- 人工驗收：等待手機長按拖移手感與捲動確認；未合併、未正式部署。

## 拖移視覺 v7

- 依使用者要求移除拖移中的浮動文字，改成只顯示檔案小圖示，保留原項目淡化與目標高亮。拖移完成後的成功通知保留。
- Chromium、WebKit 驗證拖移圖示無文字、圖片可見且可完成搬移。預覽內容已核對。
- 測試入口：https://homecloud.tailea7aa9.ts.net/static/previews/drive-mobile-v7.html 。仍待驗收，未合併或正式部署。

## 靜默取消 v8

- 依使用者要求移除「已取消拖移」通知；取消只清理拖曳狀態，成功及失敗通知保留。WebKit 驗證取消後無通知、無搬移、無殘留拖曳圖示；預覽內容核對通過。
- 入口：https://homecloud.tailea7aa9.ts.net/static/previews/drive-mobile-v8.html 。待驗收，未合併或正式部署。

## 人工驗收與發佈授權（2026-12-03）

- 使用者在詢問「v8 已測試通過，可以合併並部署到正式站嗎」後回覆「確認」。對應 v8 程式提交 7f1c48d，已授權合併與正式部署。
- 發佈前資料備份：focusflow-20261203-110637.db，已驗證。

## 正式發佈完成（2026-12-03）

- main 合併提交 af14d53；正式映像 focusflow-drive:af14d53。直接合併，未建立 PR。
- HTTPS /health/ready 回應 200，容器 healthy；線上 drive.css／drive.js 與本機內容相符。index.html、drive.html、routers/drive.py 的容器 SHA256 與合併提交一致。
- 回復映像 focusflow-rollback:pre-drive-af14d53；部署設定備份 /home/wensheng/builds/mobile-ui-override.pre-af14d53.yaml。無資料庫遷移或依賴變更。
- 已清理本機與遠端 fix/mobile-drive-layout 工作分支，保留合併歷史及驗收紀錄。
- 未在真實 Google Drive 執行測試搬移；功能驗證使用隔離資料與示範預覽，正式寫入需由使用者實際操作。
