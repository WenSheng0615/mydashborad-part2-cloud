# 手機筆記列表
目前等待手機驗收。範圍為筆記列表、雙欄檢視、工具列及刪除入口。
分支 feat/mobile-notes-list。預覽使用記憶體示範資料，重新整理重設。
預覽 https://homecloud.tailea7aa9.ts.net/static/previews/notes-mobile-v1.html

Chromium 與 WebKit 已檢查 320、390、430、1100px，涵蓋預設檢視、切換、寬度、選單開啟前後位置、Esc 返回焦點、取消刪除及點選相似標題。預覽已比對線上內容。待使用者通過後合併與正式部署。

v2 待驗收。加入帳號共用的具名色彩標籤、HEX 與色相／選色方格。兩筆示範筆記已共用「不緊急」。預覽 https://homecloud.tailea7aa9.ts.net/static/previews/notes-mobile-v2.html
已通過帳號隔離、資料庫升降版與保留既有資料測試，並在兩種瀏覽器引擎、三種手機寬度驗證選色、建立與更新標籤。正式部署時需備份並遷移到 0007_note_labels。

2026-12-03 已通過手機驗收並正式部署 b4994e5。已比對升級前後所有既有筆記欄位、資料庫完整性、正式站 HTTPS 與筆記頁資源。備份 focusflow-20261203-145532.db。
