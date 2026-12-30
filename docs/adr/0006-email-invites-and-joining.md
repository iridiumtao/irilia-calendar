# ADR-0006: 用 email 邀請，由受邀者確認後加入

**Date**: 2026-12-29（2026-12-30 從 [ADR-0004](0004-meal-plan-data-model-and-sharing.md) 拆出）
**Status**: accepted
**Deciders**: 歐東 Iridium

## Context

Owner 要讓另一半或家人加入自己的行事曆，UI 設計是輸入對方的 email。對方可能還沒註冊、已經註冊，或已經有自己的行事曆。文件結構與權限表見 [ADR-0004](0004-meal-plan-data-model-and-sharing.md)。

## Decision

Owner 用 email 建立邀請，受邀者的 email 驗證後，由本人明確按下接受才加入。App 不寄邀請信。

2026-12-30 起，每份邀請另附一組邀請碼，不靠 email 也能接受，見 [ADR-0010](0010-invite-codes.md)。下面說的是用 email 接受。

### 邀請與加入
1. 第一次登入時，先查有沒有寄給自己 email 的邀請；沒有才建立自己的行事曆，自己是 Owner。
   - 只在伺服器確認沒有行事曆後，向伺服器查一次 `pending` 的邀請（不用快取，免得漏掉而多建一本）。有邀請時等使用者選：接受其中一份，或建立自己的行事曆。查詢失敗時顯示錯誤，可以重試，不會直接建立。
   - 已經有行事曆的人之後收到邀請（例如兩個人都先註冊了，才有一方邀請另一方）：`watchMyCalendar` 不會再查邀請，改由 `useInvitesForMe`（`listenMyInvites`）提示。接受用 `switchToInvitedCalendar`：加入對方的行事曆，並放棄目前這本，**不合併**，見 [ADR-0007](0007-switching-calendars-without-merging.md)。加入後因為 `joinedAt` 最新，打開的是新加入的那本。
   - 接受需要連線：先重新整理登入狀態（`reload` 與強制更新 ID token），否則剛驗證的 email 在 Security Rules 看來仍未驗證，最多一小時。
   - 自己建立的那本行事曆，ID 固定是自己的 uid（`calendars/{uid}`）。兩支手機同時第一次登入會寫到同一份文件，後到的寫入對 Security Rules 來說是 update 而被拒；被拒的那支手機再向伺服器查一次，打開另一支手機建立的那本。接受邀請後加入的行事曆 ID 是對方的 uid，目前要開哪本仍依自己的 `joinedAt` 決定。
   - 只有伺服器確認查無行事曆才建立。只有空快取（例如新手機離線）時繼續等，不建立，以免多出一本空的行事曆。已下載過的行事曆離線也直接打開；剛建立的要等伺服器確認才算完成。
   - 成員名稱取自 Auth 的顯示名稱。註冊時 Auth 可能還沒存好名字，先用註冊表單上的名字；都拿不到時（例如 `updateProfile` 失敗後重開 App）用「成員」。Security Rules 只檢查名稱是字串。
2. Owner 寫入 `invites/{calendarId}_{email}`，文件 ID 固定，讓 Security Rules 能直接讀到。Owner 的 email 必須已驗證，邀請上記下 `invitedByEmail`。任何人都能邀請任何 email，所以 App 必須顯示邀請者的 email，並由受邀者明確按下接受，不能自動接受。
3. 受邀者接受時，用一個 batch 把自己加進 `members` 與 `memberUids`，並把邀請改成 `accepted`。Security Rules 只允許加入自己、角色與邀請相同、邀請還是 `pending`，且 `request.auth.token.email_verified` 為真、email 相符（以小寫比對）。邀請改成 `accepted` 也只能在這個 batch 裡發生，所以一份邀請只能用一次。
4. 受邀者在 email 驗證前就能讀到寄給自己的邀請，讓 App 可以提醒他先驗證。
   - App 不寄邀請信，邀請只是 Firestore 裡的一份文件。Owner 要自己告訴對方「用這個 email 註冊」；受邀者用別的 email 註冊，就查不到邀請。
5. Owner 可以取消邀請，也可以把同一份邀請重新設成 `pending`（例如停止共用後再次邀請），角色可以不同。接受過這份邀請的人（`acceptedBy`）還在行事曆裡時不能重新邀請，否則他退出後可以不經過新的邀請就回來。改成員角色要用改角色，不是重新邀請。邀請不能刪除。
6. 讀取不存在的邀請會被拒絕，而不是回傳「不存在」。App 要用 `where('email', '==', 自己的 email)` 查詢邀請。

### 邀請流程的畫面
從第二位使用者的角度（#17），會遇到三種情況：

- **還沒被邀請就先註冊**：照舊自動建立自己的行事曆，歡迎頁不多問「要建立還是加入」，大多數人第一次打開不知道怎麼選。只有自己一人時，在空的座位或首頁顯示自己的 email 與「要和別人一起用嗎？請對方用這個 email 邀請你」，讓對方邀請正確的 email。之後對方邀請時，就是下一種或第三種情況。
- **先被邀請才註冊**：受邀畫面一打開就依 `emailVerified` 顯示「先到 {email} 收信驗證，回來按加入」，不等按了失敗才說。註冊表單的 email 欄位下提醒「如果有人邀請你，請用對方邀請的 email 註冊」。歡迎頁直接分成「建立帳號」與「我已經有帳號」，新使用者少按一步。
- **兩邊都已經有自己的行事曆**：主畫面用 `useInvitesForMe` 顯示提示卡「{邀請者的 email} 邀請你一起用一本行事曆」，按鈕是「看看」與「之後再說」。加入前確認「加入後會改用 {邀請者} 的行事曆，你自己這本會關閉，不會合併」。「之後再說」只收起這一次，下次打開 App 還會出現，直到對方取消邀請。自己那本還有其他成員時不能加入，並說明原因（見 [ADR-0007](0007-switching-calendars-without-merging.md)）。

Owner 這邊：未驗證時，邀請表單先說「先到 {email} 收信驗證，才能邀請別人」，不等送出才跳錯誤；送出後提醒「請告訴 {email}，用這個 email 註冊 Irilia 就能加入」，因為 App 不會替他寄信。

不做：合併兩本行事曆、寄邀請信、邀請連結（見 Alternatives）、Apple、Google 與訪客登入（排在 [Phase 3](../roadmap.md#phase-3--product-features)）。

### email 驗證
Security Rules 要求邀請者與受邀者的 email 都已驗證（`email_verified`）。驗證信由 Firebase 寄出，常被分到垃圾郵件。

- 重寄驗證信用 `resendVerification()`（PR #19）：先重新讀取帳號，已經驗證過就不寄，回傳 `alreadyVerified`，App 直接重試加入或送出邀請。寄出時回傳收件的 email，畫面一併提醒看垃圾郵件。
- 同一個帳號兩次之間至少等一分鐘（`RESEND_COOLDOWN_MS`），按鈕顯示倒數。註冊時寄的第一封也算；Firebase 回傳 `auth/too-many-requests` 時同樣開始等待；寄送失敗不算。Firebase 沒有公開它的確切限制，一分鐘不會讓人等太久，也能避免連按到被 Firebase 封鎖。
- 等待時間只存在記憶體，App 重開就重新計算，接受這個缺口；Firebase 自己的限制仍然有效，它的錯誤會變成 `tooSoon`。

## Alternatives Considered

### 只用邀請連結或邀請碼
- **Pros**: 不依賴 email 相符，Apple「隱藏我的電子郵件」的使用者也能加入
- **Cons**: 要處理連結分享、過期與 deep link
- **Why not**: UI 設計是用 email 邀請；email 不相符的情況後來由 [ADR-0010](0010-invite-codes.md) 的邀請碼處理

## Consequences

### Positive
- 一份邀請只能由相同且已驗證的 email 使用一次

### Negative
- Owner 要自己告訴對方用哪個 email 註冊

### Risks
- **Apple 隱藏 email**：用 Apple 登入並隱藏 email 的人，登入的 email 是轉寄地址，和邀請的 email 不同，無法用 email 接受邀請。已解決：輸入邀請碼（[ADR-0010](0010-invite-codes.md)）。
- **訪客沒有 email**：訪客不能邀請別人，要先建立帳號（見 [ADR-0011](0011-guest-accounts.md)）；加入別人的行事曆可以用邀請碼。
- **未驗證的 email**：email／密碼登入時，必須先完成 email 驗證才能邀請別人，或用 email 接受邀請；受邀者可以改用邀請碼。驗證信可能被當成垃圾郵件，畫面提醒去找（見「email 驗證」）。
- **用錯 email 註冊**：受邀者用另一個 email 註冊，就查不到邀請，會自動建立自己的行事曆。輸入邀請碼就可以換過去，不必請對方重新邀請（見 [ADR-0007](0007-switching-calendars-without-merging.md)）；畫面提醒用被邀請的 email 註冊，盡量避免發生。
