# ADR-0003: 衝突採後到者贏，寫入被拒以預防為主

**Date**: 2026-12-29
**Status**: accepted
**Deciders**: 歐東 Iridium

## Context

MVP 的使用者是情侶、家人這類小群組。他們在意的是「我記的事存好了嗎？對方看得到嗎？」，而不是版本管理。

Firestore 不偵測衝突：離線寫入會排隊，恢復連線後送出，後送達的覆蓋先送達的。寫入若被永久拒絕，SDK 會將它移出佇列，本機畫面退回原狀。App 重啟後，從磁碟還原的寫入沒有 callback，所以 App 收不到拒絕通知。`waitForPendingWrites()` 在寫入被拒時也會正常完成，不能當作成功的依據。 [離線資料](https://firebase.google.com/docs/firestore/manage-data/enable-offline) · [sync_engine.cc](https://github.com/firebase/firebase-ios-sdk/blob/main/Firestore/core/src/core/sync_engine.cc)

## Decision

### 1. 同一欄位的衝突：後送達者贏
- 編輯使用 `update()`，只送出有改的欄位，不用 `set()` 覆寫整份文件。
- 開始、結束、時區與全天標記視為一組，改其中一個就整組送出。
- 每次寫入都帶 `updatedBy` 和 `updatedAt`（伺服器時間），畫面顯示最後由誰修改。

### 2. 刪除與編輯的衝突：刪除贏，但可還原
- 刪除是寫入 `deletedAt` 與 `deletedBy`，文件保留。Security Rules 禁止客戶端真正刪除文件。
- 編輯不會動到 `deletedAt`，所以晚到的編輯會保留在已刪除的項目中，從垃圾桶還原後看得到。

### 3. 寫入被拒：預防為主，不做操作紀錄

| 使用者的情況 | App 的反應 |
|---|---|
| 還沒同步 | 項目上顯示低調的圖示，同步後消失 |
| 同步成功 | 不打擾 |
| 被移出行事曆 | 顯示一次「你已不在這個行事曆」，不逐筆列出失敗的修改 |
| App 開著時寫入被拒 | 顯示「這項變更沒有存成功」，並可帶著剛才的內容重新編輯 |
| 內容太長或格式不對 | 在表單就擋下，限制與 Security Rules 一致 |

Security Rules 必須向下相容仍在使用的舊版 App。

## Alternatives Considered

### 偵測衝突並讓使用者選擇版本
- **Pros**: 不會靜默覆蓋
- **Cons**: 使用者得理解並處理版本差異
- **Why not**: 小群組可以直接溝通，知道最後由誰修改就夠了

### 另存操作紀錄，救回所有被拒的內容
- **Pros**: App 重啟後仍能告知使用者
- **Cons**: 要另外維護一份佇列狀態與復原介面
- **Why not**: 主要的拒絕原因可以先預防，不值得為剩下的少數情況增加複雜度

## Consequences

### Positive
- 沿用 Firestore 的寫入佇列，不需要自建同步層
- 使用者只在需要處理時才看到訊息

### Negative
- 同一欄位先送達的內容會被覆蓋，沒有歷史版本可查
- 所有列表查詢都要排除已刪除的項目

### Risks
- **無聲消失**：離線修改後 App 被系統關閉，重開後才被拒，該筆修改會消失且無法通知。若驗收或實際使用時在正常操作下發生，就重新評估操作紀錄。
- **後到不等於後改**：離線較久的裝置可能用較舊的修改蓋掉較新的內容。

## Verification

驗收條件見 [ADR-0001 Phase 0](0001-phased-mvp-roadmap.md#phase-0--technical-spike)。
