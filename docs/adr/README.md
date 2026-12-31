# Architecture Decision Records

各階段的項目與進度見 [路線圖](../roadmap.md)。

| ADR | Title | Status | Date |
|-----|-------|--------|------|
| [0001](0001-phased-mvp-roadmap.md) | MVP 分階段開發，先驗證離線同步再做功能 | accepted | 2026-12-29 |
| [0002](0002-native-firebase-offline-persistence.md) | 採用 React Native Firebase 與 Firestore 原生離線持久化 | accepted | 2026-12-29 |
| [0003](0003-conflict-and-rejected-write-policy.md) | 衝突採後到者贏，寫入被拒以預防為主 | accepted | 2026-12-29 |
| [0004](0004-meal-plan-data-model-and-sharing.md) | 餐點行事曆的資料模型與共用權限 | accepted | 2026-12-29 |
| [0005](0005-appearance-settings.md) | 共用外觀存在行事曆，個人設定跟著帳號走 | accepted | 2026-12-29 |
| [0006](0006-email-invites-and-joining.md) | 用 email 邀請，由受邀者確認後加入 | accepted | 2026-12-29 |
| [0007](0007-switching-calendars-without-merging.md) | 加入別人的行事曆時關閉自己那本，不合併 | accepted | 2026-12-30 |
| [0008](0008-stop-sharing-and-removed-members.md) | 停止共用保留資料，被移出的人仍可唯讀查看 | accepted | 2026-12-29 |
| [0009](0009-sync-status-and-downloaded-state.md) | 用上次同步時間區分「沒有安排」與「還沒下載」 | accepted | 2026-12-29 |
| [0010](0010-invite-codes.md) | 每份邀請附一組只能用一次的邀請碼 | accepted | 2026-12-30 |
| [0011](0011-guest-accounts.md) | 訪客用匿名帳號，之後綁定 email 保留同一本行事曆 | accepted | 2026-12-30 |
| [0012](0012-member-pictures.md) | 成員頭像存在行事曆的成員資料裡 | proposed | 2026-12-30 |
| [0013](0013-last-sync-line-on-members-page.md) | 上次同步時間放在「對面坐誰？」標題下，不在主畫面顯示狀態列 | accepted | 2026-12-30 |
| [0014](0014-personal-list-backgrounds.md) | 每個人有自己的清單背景，餐點用擁有者的顏色 | accepted | 2026-12-30 |
| [0015](0015-apple-and-google-sign-in.md) | 用系統的 Apple 與 Google 登入，Apple 只在 iPhone 提供 | proposed | 2026-12-30 |
