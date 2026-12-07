# 手機跨月週曆

2026-12-07 手機預覽 v1 待驗收。登入 HomeCloud 的網路可開啟 /static/previews/calendar-continuous-v1.html，使用示範資料。
從 12 月 1 日切換到 11 月 30 日，確認行程與七天日期。前後切週、展開再收合，保留所選日期。
已驗證 Chromium 390px 操作與跨年，日曆相關測試 10 項通過。等待手機驗收後合併部署。

v2 因手機畫面擁擠調整。日期移除外框，選取日以圓底標示，重新整理移至服務狀態旁。手機預覽 /static/previews/calendar-continuous-v2.html 已驗證 320、390px 跨月選取與展開收合，1100px 月曆及工具列可用。待手機驗收。
v3 拉開日期圓底與行程圓點的垂直距離。320、390px 已核對 8px 間距、無行程日期對齊與展開收合。手機預覽 /static/previews/calendar-continuous-v3.html 待驗收。
2026-12-07 使用者驗收 v3（afbe2a9）通過。正式部署 main 5f2bf3c，備份 focusflow-20261207-151528.db 已驗證。已核對容器檔案、正式首頁、日曆 CSS、JS 與服務健康。
