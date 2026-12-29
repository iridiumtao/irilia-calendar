# Irilia Calendar

支援離線使用與多人協作的行事曆與待辦 App。iOS 和 Android 使用 Expo Development Build，並透過 React Native Firebase 使用原生 Firebase Auth 與 Firestore。

## 開發

1. 執行 `npm ci` 安裝相依套件。
2. 把對應平台的 Firebase 設定檔放到專案根目錄。iOS 使用 `GoogleService-Info.plist`，Android 使用 `google-services.json`。Git 會忽略這兩個檔案。
3. 執行 `npm run ios` 或 `npm run android` 建置並啟動開發版。iOS 需要 Xcode，Firebase Apple SDK 透過 Swift Package Manager 安裝。

開發版已安裝後，只改 JavaScript 或 TypeScript 時，執行 `npm start` 並開啟已安裝的 App 即可。原生相依套件或 Expo config plugin 有變更時才需要重建。執行 `npm run typecheck` 可檢查 TypeScript。

## iOS 建置警告與啟動日誌

`npm run ios` 建置時，React Native 產生的標頭可能出現 `-Wincomplete-umbrella`，RNFirebase 的標頭則可能出現 `-Wnullability-completeness`。若要在本機重建時隱藏這兩類警告，可將以下旗標追加至 iOS app target 的 `Debug` build settings，保留原本的設定值。

| Xcode build setting | 要追加的旗標 |
| --- | --- |
| `OTHER_CFLAGS`、`OTHER_CPLUSPLUSFLAGS` | `-Wno-incomplete-umbrella -Wno-nullability-completeness` |
| `OTHER_SWIFT_FLAGS` | `-Xcc -Wno-incomplete-umbrella -Xcc -Wno-nullability-completeness` |

`ios/` 由 Expo prebuild 產生。若要讓上述設定在重新產生專案後繼續生效，請加在 [iOS config plugin](plugins/with-rnfirebase-ios.js)。

`PointerUI`、`CKBrowserSwitcherViewController` 和 `customAuthDomain: (null)` 是啟動後的原生日誌。日常開發可只執行 `npm start`，再從模擬器手動開啟已安裝的開發版，避開 `expo run:ios` 附加的原生日誌串流。

## 架構

- [MVP 路線圖](docs/adr/0001-phased-mvp-roadmap.md)
- [Firebase SDK 選型與離線驗證](docs/adr/0002-native-firebase-offline-persistence.md)
