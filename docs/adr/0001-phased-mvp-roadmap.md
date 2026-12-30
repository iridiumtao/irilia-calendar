# ADR-0001: MVP 分階段開發，先驗證離線同步再做功能

**Date**: 2026-12-29
**Status**: accepted
**Deciders**: 歐東 Iridium

## Context

Irilia Calendar 是兩人共用的餐點行事曆，附帶購物清單。每人每天記一餐（自己煮、外食、吃剩菜、還不確定），每餐有一張由字串組成的待辦清單；購物行程可以有日期，也可以先不排日期。前端先以兩人設計，後端要能直接支援家庭多人。

離線衝突、成員移除與帳號快取隔離如果太晚驗證，可能得回頭修改資料模型。決定當下已完成 Expo 專案與 React Native Firebase 設定。

## Decision

我們依 Phase 0 到 Phase 4 的順序開發：先做技術驗證，再依序完成個人餐點行事曆、共用、產品功能與強化上線。

Firebase SDK 選型見 [ADR-0002](0002-native-firebase-offline-persistence.md)，衝突與寫入被拒的行為見 [ADR-0003](0003-conflict-and-rejected-write-policy.md)，資料模型與權限見 [ADR-0004](0004-meal-plan-data-model-and-sharing.md)。

| 階段 | 目標 | 範圍 |
|---|---|---|
| Phase 0 — Technical Spike | 確認 Firestore 的離線行為夠用 | MVP |
| Phase 1 — Personal Meal Plan | 一個人能用的餐點行事曆 | MVP |
| Phase 2 — Sharing | 和家人共用；**完成後即為 MVP** | MVP |
| Phase 3 — Product Features | Apple、Google 與訪客登入、刪除帳號、條款與政策 | MVP 之後 |
| Phase 4 — Hardening | 強化測試、監控、正式部署與雙平台上架 | MVP 之後 |

各階段的項目、驗收條件與進度見 [路線圖](../roadmap.md)。

## Alternatives Considered

### 功能優先，離線與共用之後再補
- **Pros**: 較早有可展示的畫面
- **Cons**: 衝突與成員移除的處理可能迫使資料模型重做
- **Why not**: 離線同步是風險最高的部分

### 第一階段就做共用
- **Pros**: 權限模型一開始就定型
- **Cons**: 同時除錯權限、同步與 CRUD，問題難以定位
- **Why not**: 個人行事曆可以先獨立驗證；資料模型在 Phase 1 就依 ADR-0004 支援多人，所以 Phase 2 不必改 schema

## Consequences

### Positive
- 寫產品功能前就知道 Firestore 離線行為是否夠用
- 每個階段都有可驗收的範圍

### Negative
- Phase 0 不會產出使用者看得到的功能
- 共用功能較晚才能取得回饋

### Risks
- **Security Rules 太晚測試**：Emulator Tests 從 Phase 1 隨規則一起寫，Phase 4 只做補強。
- **衝突靜默覆蓋**：Firestore 離線寫入預設是後寫入者覆蓋，transaction 離線時無法執行。處理方式見 [ADR-0003](0003-conflict-and-rejected-write-policy.md)。
- **Spike 結果**：見 [Phase 0 Spike 報告](../phase-0-spike-report.md)，包括必須由 App 處理的事項與還沒驗證的部分。
- **首次下載與離線重開分不清**（已處理）：見 [ADR-0009](0009-sync-status-and-downloaded-state.md)。
- **資料結構還會小改**：測試資料的形狀集中在 `e2e/phase0/model.mjs`，schema 調整時一併更新，並重跑 `npm run test:phase0`。
