# ADR-0015: 用系統的 Apple 與 Google 登入，Apple 只在 iPhone 提供

**Date**: 2026-12-30
**Status**: proposed
**Deciders**: 歐東 Iridium

## Context

情境：有人想用這本行事曆，但不想再記一組密碼，也不想去收驗證信；或訪客用順手了，想用最少的步驟留住行事曆。App Store 審查準則 4.8 也要求，提供 Google 登入時要有像 Apple 登入這樣的替代方式。

iOS 只用 Swift Package Manager（見 [AGENTS.md](../../AGENTS.md)），新的原生套件必須支援。

## Decision

用 `expo-apple-authentication` 與 `@react-native-google-signin/google-signin` 開啟系統的登入視窗，拿到的 token 交給 Firebase Auth。

- **位置**：放在 email 表單上方，註冊、登入與訪客建立帳號共用。新舊使用者按同一個按鈕，沒有帳號時 Firebase 會建立。
- **Apple 只在 iPhone**：按鈕用 Apple 提供的元件。nonce 先雜湊再給 Apple，由 Firebase 核對，避免 token 被重複使用。
- **Google 每次都先選帳號**：Android 預設會直接沿用上次的帳號，家裡共用手機時容易登入錯人。
- **訪客**：用 `linkWithCredential` 綁定，uid 與行事曆不變（見 [ADR-0011](0011-guest-accounts.md)）。那個帳號已經用過時，請他換一個帳號，或登出後改用它登入；不合併。
- **名字**：Apple 只在第一次提供名字，隨 token 一起交給 Firebase。綁定訪客時 Firebase 不會補名字，由 App 補上。
- **隱藏 email**：分享頁不請對方邀請 `@privaterelay.appleid.com` 的地址，只請他輸入邀請碼（見 [ADR-0010](0010-invite-codes.md)）。
- **Google 的設定**：web client ID 寫在 `src/auth/googleClient.ts`，它是公開資訊。還沒填時不顯示 Google 按鈕。
- **自動連結**：Google 套件自帶的 `Package.swift` 匯出 React Native 模組，但沒有匯出它的 Expo adapter，Expo 的 SwiftPM 同步會因此中止，所以在 `package.json` 用 `expo.autolinking.apple.exclude` 排除 adapter。React Native 模組不受影響。adapter 只負責把 URL 轉給 Google SDK，而 SDK 使用的 AppAuth 3 只透過 `ASWebAuthenticationSession` 登入，會自己接收結果。

## Alternatives Considered

### Firebase 內建的網頁登入（`signInWithPopup`）
- **Pros**: 不用加原生套件
- **Cons**: Firebase iOS SDK 不允許用它做 Apple 登入，會直接 crash
- **Why not**: Apple 登入還是要另外做

### Android 也提供 Apple 登入
- **Pros**: 用 Apple 註冊的人換到 Android 後仍能登入
- **Cons**: 要在 Apple 後台另外建立 Services ID 與金鑰，走網頁登入
- **Why not**: Android 使用者有 Google 與 email 可用，等真的有人遇到再做

## Consequences

### Positive
- Google 與 Apple 的 email 視為已驗證，不用收驗證信就能邀請與接受邀請

### Negative
- 多三個原生套件（含計算 nonce 雜湊的 `expo-crypto`），要重新建置開發版
- 只用 Apple 註冊的人，換到 Android 後無法登入

### Risks
- **尚未實際登入**：2026-12-31 在 iOS 27.3 模擬器上建置成功，App 能開啟，也能叫出 Apple 的視窗。Apple 與 Google 的完整登入還要在實機確認。
- **隱藏 email 的人邀請別人時**，對方看到的邀請者是 Apple 的轉寄地址，認不出是誰。先接受：邀請由本人透過其他 App 傳給對方。
- **同一個 email 先用密碼註冊、但沒有驗證**，之後用 Google 登入時，Firebase 會改用 Google，原本的密碼失效。行事曆不變。
- **刪除帳號**時要撤銷 Apple 的 token，和[路線圖](../roadmap.md)的「在 App 內刪除帳號」一起做。
