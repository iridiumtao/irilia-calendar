# ADR-0009: 用上次同步時間區分「沒有安排」與「還沒下載」

**Date**: 2026-12-29（2026-12-30 從 [ADR-0001](0001-phased-mvp-roadmap.md) 拆出）
**Status**: accepted
**Deciders**: 歐東 Iridium

## Context

離線打開 App 時，空白的一天可能是「這天沒有安排」，也可能是「還沒下載」，使用者會被誤導。`serverConfirmed` 只記得這次訂閱有沒有收到伺服器快照，App 離線重開後會是 false。

## Decision

監聽另外回傳三個欄位，餐點與採買清單各自一份：
- `upToDate`：最新的快照來自伺服器，而且這支手機的修改都已被確認（`!fromCache && !hasPendingWrites`）。
- `lastSyncedAt`：這支手機上次處於 `upToDate` 的時間，重開後仍保留；從沒同步過是 `null`。同步中每次快照都更新記憶體裡的時間，但最多每分鐘寫入一次；離開同步（變成離線或有未確認的修改）時立刻寫入。App 在同步中被關掉，最多少記一分鐘。
- `downloaded`：等於 `lastSyncedAt !== null`。空白狀態用它判斷「這天沒有安排」或「還沒下載」。
- 同步狀態列：`upToDate` 時不顯示；否則顯示「上次同步 HH:mm」，`lastSyncedAt` 是 `null` 時顯示「還沒同步過」。UI 合併餐點與採買清單：兩者都 `upToDate` 才算最新，時間取較早的那個。Firestore 要過一小段時間才會發現自己離線，所以這是最後一次確認同步的時間，不是精確的斷線時間。
- 儲存：用 `expo-file-system` 在文件資料夾裡每個 Firebase app、使用者、行事曆、清單各存一個 ISO 時間文字檔（Expo 本來就內含，沒有新增原生模組）。Firebase app 也是路徑的一部分，因為 Emulator 模式用自己的 app，在那裡登出不能清掉正式帳號的時間。登出時先 `terminate` 停掉所有監聽，再清掉該 app 的時間，最後清 Firestore 快取，避免監聽在清除後又寫回去。

## Alternatives Considered

### 只用 `serverConfirmed`
- **Pros**: 不必在手機上另外存時間
- **Cons**: 只記得這次訂閱，App 離線重開後會是 false
- **Why not**: 已下載過的使用者離線重開時，會被當成還沒下載

## Consequences

### Positive
- 離線重開後仍能區分兩種空白，並顯示上次同步的時間

### Negative
- 顯示的是最後一次確認同步的時間，不是精確的斷線時間

### Risks
- **時間寫入失敗**：只影響下次啟動，該次會顯示較舊的時間或「還沒同步過」，直到連上線。

## Verification

Emulator 測試涵蓋首次下載、離線重開、未確認的修改與登出清除；實機上的離線重開，等空白狀態與同步狀態列接上後再一起驗收。
