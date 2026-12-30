# Irilia Calendar

兩人或一家人共用的餐點行事曆，附帶購物清單，可離線使用。iOS 和 Android 使用 Expo Development Build，並透過 React Native Firebase 使用原生 Firebase Auth 與 Firestore。

## 開發

1. 執行 `npm ci` 安裝相依套件。
2. 把對應平台的 Firebase 設定檔放到專案根目錄。iOS 使用 `GoogleService-Info.plist`，Android 使用 `google-services.json`。Git 會忽略這兩個檔案。
3. 執行 `npm run ios` 或 `npm run android` 建置並啟動開發版。iOS 需要 Xcode，Firebase Apple SDK 透過 Swift Package Manager 安裝。

開發版已安裝後，只改 JavaScript 或 TypeScript 時，執行 `npm start` 並開啟已安裝的 App 即可。原生相依套件或 Expo config plugin 有變更時才需要重建。執行 `npm run typecheck` 可檢查 TypeScript。

執行 `npm run test:rules` 會啟動 Firestore Emulator，跑 Security Rules 與 `src/data` 資料層的測試，需要 Java 21 以上。測試時 `@react-native-firebase/firestore` 會換成 Firebase JS SDK，兩者的 modular API 相同，所以測的是 App 實際使用的程式碼。

## Phase 0 測試

`npm run test:phase0` 會自動啟動 Firebase Emulator、測試用 Metro 與裝置，跑完 [路線圖](docs/roadmap.md#phase-0--technical-spike) Phase 0 的所有驗收項目，限時 30 分鐘。測試只連到本機 Emulator 的 `demo-irilia` 專案，不會碰到正式的 Firebase 專案。

| 指令 | 範圍 |
| --- | --- |
| `npm run test:phase0` | Emulator 測試，加上 iOS 模擬器（macOS 預設） |
| `npm run test:phase0 -- android` | Emulator 測試，加上 Android 裝置或模擬器 |
| `npm run test:phase0 -- emulator` | 只跑 Emulator 測試 |

需要的環境：

- Java，給 Firestore Emulator 使用，建議 21。firebase-tools 14 遇到較舊的版本只會警告，firebase-tools 15 起會要求 21。`java` 要在 PATH 上，或設定 `JAVA_HOME` 並把 `$JAVA_HOME/bin` 加到 PATH。Android Studio 內附的 JDK 也可以用。
- iOS：已安裝的開發版。找不到時會自動 prebuild 並用 `xcodebuild` 建置。測試使用名為 `Irilia Phase 0` 的模擬器，沒有就自動建立；可用 `IRILIA_IOS_SIMULATOR` 改名，或用 `IRILIA_IOS_APP` 指定 `.app`。
- Android：連著一台裝置或已開啟的模擬器；有多台時設定 `ANDROID_SERIAL`。沒有裝置時，可設定 `IRILIA_AVD` 讓測試自動開啟模擬器。找不到 APK 時會自動 prebuild 並用 Gradle 建置，也可用 `IRILIA_ANDROID_APK` 指定。

測試資料的形狀集中在 [e2e/phase0/model.mjs](e2e/phase0/model.mjs)，資料結構調整時只改這裡。紀錄與結果寫在 `e2e/phase0/out/`。

## iOS 建置警告與啟動日誌

`npm run ios` 建置時，React Native 產生的標頭可能出現 `-Wincomplete-umbrella`，RNFirebase 的標頭則可能出現 `-Wnullability-completeness`。若要在本機重建時隱藏這兩類警告，可將以下旗標追加至 iOS app target 的 `Debug` build settings，保留原本的設定值。

| Xcode build setting | 要追加的旗標 |
| --- | --- |
| `OTHER_CFLAGS`、`OTHER_CPLUSPLUSFLAGS` | `-Wno-incomplete-umbrella -Wno-nullability-completeness` |
| `OTHER_SWIFT_FLAGS` | `-Xcc -Wno-incomplete-umbrella -Xcc -Wno-nullability-completeness` |

`ios/` 由 Expo prebuild 產生。若要讓上述設定在重新產生專案後繼續生效，請加在 [iOS config plugin](plugins/with-rnfirebase-ios.js)。

`PointerUI`、`CKBrowserSwitcherViewController` 和 `customAuthDomain: (null)` 是啟動後的原生日誌。日常開發可只執行 `npm start`，再從模擬器手動開啟已安裝的開發版，避開 `expo run:ios` 附加的原生日誌串流。

## 架構

- [路線圖與進度](docs/roadmap.md)
- [分階段開發的決策](docs/adr/0001-phased-mvp-roadmap.md)
- [Firebase SDK 選型與離線驗證](docs/adr/0002-native-firebase-offline-persistence.md)
- [衝突與寫入被拒的處理](docs/adr/0003-conflict-and-rejected-write-policy.md)
- [資料模型與共用權限](docs/adr/0004-meal-plan-data-model-and-sharing.md)
- [其他決策](docs/adr/README.md)
