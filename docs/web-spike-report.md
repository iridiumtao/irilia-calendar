# Expo Web 可行性研究

2026-12-30，在 `a4b4b37` 的暫存副本試跑。目標是確認現有 App 能否在瀏覽器登入、開啟共用月曆並寫入餐點。初步實測含編譯約 3 分 57 秒。導入留待之後安排。

## 實測結果

1. 在暫存副本的 `app.json` 加入 `web` 平台，安裝 Expo SDK 59 建議的 `react-dom@19.3.0`、`react-native-web@0.22.0` 和 `@expo/metro-runtime@59.0.3`。使用 `expo start --web --localhost --port 8096` 後，Chrome 可顯示登入頁。
2. 使用原本的 React Native Firebase 登入訪客後，[月曆查詢的 `onSnapshot`](../src/data/calendars.ts) 拋出 `[firestore/unsupported] Not supported in the lite SDK.`。此版本的 Web fallback 使用 Firestore Lite，缺少共用月曆依賴的即時監聽。
3. 改用完整的 Firebase JS SDK 後，用 `mia@example.test` 登入本機 Auth emulator，看到 Mia 和 Leo 的共用月曆。將當日餐別設為「自己煮」，再開新分頁，確認同帳號仍讀得到該餐別。

測試使用當時專案的 Firestore Rules 與獨立的 `demo-irilia-web-probe` 模擬專案。Expo 跑在 `8096`，Auth 和 Firestore 分別用 `9599`、`8580`，避開原有模擬器的埠。暫存目錄與本機服務可能已清除，原始碼與套件變更均只做在暫存副本。

## 暫存原型的做法與限制

- Metro 只在 Web 將 React Native Firebase 的 App、Auth 與 Firestore import 對應到 `firebase/app`、`firebase/auth` 與完整的 `firebase/firestore`。Web 用獨立的 `src/firebase.web.ts` 初始化並連到模擬器。資料層沿用現有呼叫方式，與[資料層測試映射 Firestore 套件的做法](../test/jest.config.js)相同。
- `expo-file-system` 在此版本的 Web 實作無法提供現有的檔案儲存功能。原型用[測試用記憶體檔案系統](../test/fakeFileSystem.ts)支援[上次同步時間](../src/data/syncTime.ts)和[被移除的月曆紀錄](../src/data/removedCalendars.ts)，暫時略過 Web 登出時清除 Firestore 快取的流程。
- Chrome 能操作已測的畫面，但 SVG 的原生無障礙屬性在 DOM 產生警告。瀏覽器返回、分享、鍵盤操作、購物清單和其他瀏覽器尚未驗證。開新分頁讀回餐別只確認了線上寫入，離線重開與兩個帳號即時同步仍待驗證。

## 導入時的工作量

| 目標 | 估計 | 工作範圍 |
| --- | --- | --- |
| 可重複啟動的 localhost 版 | 30–60 分鐘 | 把 Web 依賴、平台設定和模擬器啟動方式收進專案。重跑登入、共用月曆和餐點讀寫，檢查 TypeScript 與既有測試。 |
| 家人可試用的純線上 Web 版 | 合計約 1.5–3 小時 | 接上 Firebase Web 設定，處理斷線時暫停操作與連線恢復，驗證兩帳號同步、登出換帳號、瀏覽器返回和分享。公開部署另計。 |

Web 採純線上模式。使用 Firestore 的記憶體快取，不啟用 IndexedDB 持久化、網頁離線快取或跨重開的待送寫入保留。偵測到斷線時暫停操作並提示使用者。若送出途中斷線，在伺服器確認前讓畫面維持未確認狀態，驗證恢復連線後的結果。換帳號時確認畫面與記憶體中的上一個帳號資料已清掉。原生端的離線行為見 [ADR-0002](adr/0002-native-firebase-offline-persistence.md)。

[Expo Web 開發文件](https://docs.expo.dev/workflow/web/) · [Firestore 離線快取](https://firebase.google.com/docs/firestore/manage-data/enable-offline)
