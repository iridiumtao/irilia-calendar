# ADR-0001: MVP 分階段開發，先驗證離線同步再做功能

**Date**: 2026-12-29
**Status**: accepted
**Deciders**: 歐東 Iridium

## Context

Irilia Calendar 是整合行事曆與 Todo 的行動 App，需要支援離線操作與多人協作。離線衝突與帳號快取隔離如果太晚驗證，可能得回頭修改資料模型。決定當下已完成 Expo 專案與 React Native Firebase 設定。

## Decision

我們依 Phase 0 到 Phase 4 的順序開發：先做技術驗證，再依序完成個人工作區、協作、產品功能與強化上線。

Firebase SDK 選型與離線驗證進度見 [ADR-0002](0002-native-firebase-offline-persistence.md)。

### Phase 0 — Technical Spike
- [ ] Expo Development Build + React Native Firebase
- [ ] 離線 CRUD 與 App 重啟測試

以下 spike 的行為依據見 [ADR-0003](0003-conflict-and-rejected-write-policy.md)。每一項在 iOS 與 Android 都通過才打勾。

**S1 兩個裝置離線修改後的衝突**
- [ ] S1.1 兩人改不同欄位，兩邊的修改都保留
- [ ] S1.2 兩人改同一欄位，後送達者的內容保留，`updatedBy` 是後送達者
- [ ] S1.3 一人改時間、一人改時區，結果是其中一人的完整時段，不會混合
- [ ] S1.4 刪除與編輯不論誰先送達，項目都維持已刪除，還原後看得到對方的編輯
- [ ] S1.5 客戶端無法真正刪除文件

**S2 寫入被拒**
- [ ] S2.1 成員在正常操作下（新增、編輯、刪除、還原、編輯已被刪除的項目）沒有任何寫入被拒
- [ ] S2.2 離線修改期間被移出行事曆，App 能辨識原因，且只顯示一次說明
- [ ] S2.3 App 開著時寫入被拒，能收到錯誤並帶回剛才輸入的內容
- [ ] S2.4 一筆寫入被拒，不影響後面的寫入
- [ ] S2.5 記錄 App 重啟後寫入被拒的實際行為，確認已知缺口的範圍
- [ ] S2.6 表單擋下的內容與 Security Rules 擋下的一致
- [ ] S2.7 未同步圖示在離線修改後出現，同步後消失，重啟後仍正確

**S3 重複行程的資料模型**
- [ ] S3.1 主文件加單次例外文件的模型，能表達修改單次、刪除單次、修改此次及之後
- [ ] S3.2 兩人離線改同一系列的不同次，兩邊都保留；改同一次則後送達者贏
- [ ] S3.3 跨日光節約時間仍維持當地時間，全天行程不會偏移一天
- [ ] S3.4 改了系列規則後，既有例外的處理方式明確，不會出現孤兒或重複的行程
- [ ] S3.5 離線時只靠快取就能展開一個月的行程

**S4 帳號切換與本機快取隔離**
- [ ] S4.1 A 登出、B 登入後，B 離線時看不到 A 的資料
- [ ] S4.2 A 尚未同步的寫入不會以 B 的身分送出，A 重新登入後仍會送出
- [ ] S4.3 比較登出流程的做法並選定一種，不會讓使用者在不知情下失去未同步的修改

**S5 快取完整性**
- [ ] S5.1 離線時能看到已載入過的月份
- [ ] S5.2 離線時能區分「沒有行程」與「這個月還沒下載」

### Phase 1 — Personal Workspace
- [ ] Firebase Authentication
- [ ] Workspace 與基礎 Security Rules
- [ ] Todo List CRUD
- [ ] Calendar Event CRUD
- [ ] 離線操作與同步狀態

### Phase 2 — Collaboration
- [ ] Workspace 邀請與加入
- [ ] Owner / Editor / Viewer 權限
- [ ] 多人非同步編輯
- [ ] Conflict Resolution Policy
- [ ] Soft Delete 與成員移除

### Phase 3 — Product Features
- [ ] Recurring Events
- [ ] Recurring Tasks
- [ ] Calendar / Todo 整合呈現
- [ ] 跨時區與 All-day Events
- [ ] 帳號刪除及資料匯出

### Phase 4 — Hardening
- [ ] Security Rules Emulator Tests
- [ ] 多裝置 E2E Tests
- [ ] 離線及同步失敗測試
- [ ] Firestore 用量監控
- [ ] CI/CD 與正式部署

## Alternatives Considered

### 功能優先，離線與協作之後再補
- **Pros**: 較早有可展示的畫面
- **Cons**: 衝突處理可能迫使資料模型重做
- **Why not**: 離線同步是風險最高的部分

### 第一階段就做多人協作
- **Pros**: 權限模型一開始就定型
- **Cons**: 同時除錯權限、同步與 CRUD，問題難以定位
- **Why not**: 個人工作區可以先獨立驗證

## Consequences

### Positive
- 寫產品功能前就知道 Firestore 離線行為是否夠用
- 每個階段都有可驗收的範圍

### Negative
- Phase 0 不會產出使用者看得到的功能
- 協作功能較晚才能取得回饋

### Risks
- **資料模型返工**：時區、All-day、`deletedAt`、Workspace 歸屬等欄位，在 Phase 1 設計 schema 時就先定好。
- **Security Rules 太晚測試**：Emulator Tests 從 Phase 1 隨規則一起寫，Phase 4 只做補強。
- **衝突靜默覆蓋**：Firestore 離線寫入預設是後寫入者覆蓋，transaction 離線時無法執行。處理方式見 [ADR-0003](0003-conflict-and-rejected-write-policy.md)。
