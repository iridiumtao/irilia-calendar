# ADR-0011: 訪客用匿名帳號，之後綁定 email 保留同一本行事曆

**Date**: 2026-12-30
**Status**: accepted
**Deciders**: 歐東 Iridium

## Context

情境：一個人剛裝好 App，想先排幾天餐點看看好不好用，還不想填 email 和密碼。用得順手、想和對方一起用時，才願意註冊，而且不想重排一次。

行事曆的文件 ID 就是帳號的 uid（見 [ADR-0004](0004-meal-plan-data-model-and-sharing.md)），共用靠已驗證的 email 邀請（見 [ADR-0006](0006-email-invites-and-joining.md)）。

## Decision

訪客使用 Firebase 匿名登入。想留住行事曆或共用時，用 `linkWithCredential` 綁定 email 與密碼，uid 不變，所以行事曆照舊。

- 訪客第一次登入需要連線，之後和正式帳號一樣可以離線使用。
- 訪客沒有 email，不查邀請，直接建立自己的行事曆；成員名稱先用預設值，畫面上顯示「你」。
- 訪客可以在分享頁輸入邀請碼，加入別人的行事曆（見 [ADR-0010](0010-invite-codes.md)）。加入時同樣用預設名稱，對方在他註冊前會看到「成員」。
- 分享頁不顯示寄送邀請的表單，改請訪客先建立帳號。設定頁也提供同樣的入口。
- 登出後無法再登入同一個匿名帳號，所以訪客登出一定先問，主要選項是建立帳號。
- 綁定後補寫成員名稱：Security Rules 允許成員改自己的 `name`，不能藉此改角色、`joinedAt` 或別人的資料。只有名稱仍是預設值時才會自動補寫。
- 綁定的 email 已經有帳號時，請使用者換一個 email，或登出後改用那個帳號登入。兩本行事曆不合併，和 [ADR-0007](0007-switching-calendars-without-merging.md) 一致。
- 不做：綁定 Apple 或 Google（等這兩種登入完成）、刪除訪客帳號（和「在 App 內刪除帳號」一起做）、自動清除閒置的訪客帳號。

## Alternatives Considered

### 不登入，行事曆只存在手機上
- **Pros**: 第一次使用也不需要連線，伺服器不會留下訪客資料
- **Cons**: 要另做一套本機儲存，註冊時再搬到 Firestore
- **Why not**: 匿名登入沿用現有的資料層與 Security Rules，綁定時不用搬資料

### email 已有帳號時，把訪客的內容搬過去
- **Pros**: 使用者不必重排
- **Cons**: 兩本的餐點、購物行程與外觀設定可能衝突
- **Why not**: 和 ADR-0007 不合併的理由相同

## Consequences

### Positive
- 不用註冊就能開始排餐，註冊後內容都在
- 資料層不必區分訪客與正式帳號

### Negative
- 訪客登出或換手機後回不去原本的行事曆，資料仍留在 Firestore。在 iOS 模擬器上移除再重裝 App，訪客仍保持登入（登入狀態存在鑰匙圈）；Android 未驗證

### Risks
- **正式環境要先設定**：Firebase 主控台要啟用 Anonymous 登入，並部署新的 `firestore.rules`，否則訪客登入會失敗，名稱也補不上去。
- **自動清除**：Identity Platform 可以設定自動刪除建立超過 30 天的匿名帳號。啟用後，還在使用的訪客也會失去行事曆，所以不要啟用。
