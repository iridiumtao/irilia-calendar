# ADR-0002: 採用 React Native Firebase 與 Firestore 原生離線持久化

- **Date**: 2026-12-29
- **Status**: accepted
- **Deciders**: 歐東 Iridium

## Context

Irilia Calendar 的 iOS 和 Android MVP 需要在使用者登入並下載資料後，支援離線查看與編輯餐點及購物清單。已寫入本機的待同步變更要在 App 程序重啟後保留，恢復連線時再送交伺服器。兩種 Firebase SDK 都能提供 Auth 和 Firestore，但 Firebase JS SDK 在 React Native 上缺少 Firestore 磁碟持久化。 [Firebase JS SDK 平台支援](https://firebase.google.com/docs/web/environments-js-sdk#other-environments)

## Decision

我們使用 Expo Development Build，透過 `@react-native-firebase/app`、`auth` 和 `firestore` 使用 iOS 和 Android 的 Firebase 原生 SDK。Firebase Auth 負責身分驗證，Firestore 負責資料儲存、預設啟用的本機持久化和重新連線時的同步，工作區存取權限由 Firestore Security Rules 管理。 [Expo Firebase 指南](https://docs.expo.dev/guides/using-firebase/) · [Firestore 離線持久化](https://firebase.google.com/docs/firestore/manage-data/enable-offline)

MVP 使用 Firestore 快取及寫入佇列，暫緩獨立 SQLite、ORM、自建 API 及同步引擎。若產品需要首次啟動即可在無帳號、無網路的情況下完整使用，或要求完整歷史資料永久保留在本機，就重新評估以本機資料庫為主要儲存的架構。

iOS 由 Expo prebuild 將 RNFirebase 橋接源碼加入 Xcode app target，Firebase Apple SDK 由 Swift Package Manager 解析。Android 透過原生 autolinking 整合。 [Firebase 初始化](../../src/firebase.ts) · [Expo 設定](../../app.json) · [iOS config plugin](../../plugins/with-rnfirebase-ios.js)

## Alternatives Considered

| 方案 | 優點 | 取捨 |
|---|---|---|
| Firebase JS SDK | 可用 Expo Go，支援 Auth 與 Firestore | React Native 上的 Firestore 缺少磁碟持久化，無法滿足重啟後保留待同步寫入的需求 |
| SQLite 為主、另建同步層 | 可支援免帳號使用，由 App 控制完整本機資料 | 必須另外處理寫入佇列、權限及跨裝置衝突，成本超出目前 MVP 的需求 |

## Consequences

- 使用者可離線操作已快取的資料。Firestore 可清理舊快取，未曾下載的文件也可能查不到。原生 SDK 會保留已入列的寫入，並在重新連線後嘗試送出。 [Firestore 離線資料](https://firebase.google.com/docs/firestore/manage-data/enable-offline) · [Firestore Apple SDK 寫入佇列](https://firebase.google.com/docs/reference/swift/firebasefirestore/api/reference/Classes/Firestore)
- 開發與驗收使用包含 RNFirebase 原生模組的開發版。更新原生依賴時需要重建。
- 日常離線 CRUD 使用一般文件寫入，需原子性時可用 batched writes。需要讀取伺服器最新狀態的 transaction 在離線時會失敗。UI 以本機快照更新，透過 `hasPendingWrites` 標示待同步。 [Firestore 交易與批次寫入](https://firebase.google.com/docs/firestore/manage-data/transactions) · [Firestore 監聽事件](https://firebase.google.com/docs/firestore/query-data/listen)
- 雲端權限變更可能導致重新連線後的寫入遭拒。帳號切換時的本機可見性，以及雙裝置衝突的結果，納入 Phase 0 驗收。 [MVP 路線圖](0001-phased-mvp-roadmap.md#phase-0--technical-spike)

## Verification

- iOS Development Build 在停用 CocoaPods 的情況下建置並啟動，確認 Firebase App、Auth 與 Firestore 原生模組可用。Android prebuild 已通過，完整建置待驗證。
- 在 iOS 27.3 模擬器用隔離的 Firebase 測試實例停用 Firestore 網路，新增兩份文件、更新一份、刪除另一份。完全結束並重啟 App，再停用測試實例網路並從快取查詢，確認更新值仍在、被刪除的測試文件未出現在結果中，且保留的文件仍標記 `hasPendingWrites = true`。
- 待驗證項目包括恢復連線後的伺服器確認、Android 離線重啟、雙裝置衝突，以及帳號切換時的快取隔離。
