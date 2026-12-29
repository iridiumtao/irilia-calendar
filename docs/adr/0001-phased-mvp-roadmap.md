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
- [ ] 兩個裝置離線修改後的衝突測試
- [ ] 帳號切換與本機快取隔離測試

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
- **衝突靜默覆蓋**：Firestore 離線寫入預設是後寫入者覆蓋，transaction 離線時無法執行。Phase 0 的衝突測試結果另立一份 ADR。
