# 路線圖

各階段的項目、驗收條件與進度。項目確認完成後在這裡打勾。為什麼這樣分階段，見 [ADR-0001](adr/0001-phased-mvp-roadmap.md)。

**MVP = Phase 2 完成**（Phase 0 到 Phase 2 的項目全部打勾）。Phase 3 與 Phase 4 在 MVP 之後。

## Phase 0 — Technical Spike

Phase 0 只驗證 Firestore 本身會怎麼做，也就是可能逼我們改資料模型的不確定性。我們自己的 Security Rules 對不對，隨 Phase 1、2 的 Emulator 測試驗證。

測試在 Firestore Emulator 與 iOS 模擬器上執行，全部要能用一個指令、30 分鐘內自動跑完。這台 Mac 沒有 Android SDK，Android 的驗證移到 Phase 4。

測試指令是 `npm run test:phase0`，見 [README](../README.md#phase-0-測試)。2026-12-29 在 iOS 27.3 模擬器上全部通過，耗時 137 秒。Android 於 2026-12-29 在 Android 17 模擬器上全部通過，耗時 194 秒（見 Phase 4）。

- [x] Expo Development Build + React Native Firebase（iOS，見 [ADR-0002](adr/0002-native-firebase-offline-persistence.md)）
- [x] 離線 CRUD 與 App 重啟測試（iOS，見 [ADR-0002](adr/0002-native-firebase-offline-persistence.md)）
- [x] 所有 Phase 0 測試收進 repo，一個指令在 30 分鐘內全自動跑完

**S1 兩個裝置離線修改後的衝突**（Emulator）
- [x] S1.1 兩人改同一份文件的不同欄位，兩邊的修改都保留
- [x] S1.2 兩人改同一欄位，後送達者的內容保留，`updatedBy` 是後送達者
- [x] S1.3 兩人在同一張清單的 map 各新增項目，兩邊的項目都保留
- [x] S1.4 一人用 `deleteField()` 移除項目、另一人勾選同一項目，不論誰先送達，結果都沒有 `text`
- [x] S1.5 兩台裝置對同一個固定 ID 各寫入一次 `set()`，最後只有一份文件，內容是後送達的那份
- [x] S1.6 刪除與編輯不論誰先送達，文件都維持已刪除

**S2 寫入被拒**（iOS）
- [x] S2.1 App 開著時寫入被拒，能收到錯誤
- [x] S2.2 一筆寫入被拒，不影響後面其他文件的寫入
- [x] S2.3 記錄 App 重啟後寫入被拒的實際行為，確認已知缺口的範圍
- [x] S2.4 離線修改期間被移出行事曆，App 能辨識原因，且只顯示一次說明
- [x] S2.5 離線修改期間被改成只能看，App 能辨識原因，且只顯示一次說明
- [x] S2.6 未同步標示在離線修改後出現，同步後消失，重啟後仍正確

**S3 帳號切換與本機快取隔離**（iOS）
- [x] S3.1 A 登出、B 登入後，B 離線時看不到 A 的資料
- [x] S3.2 A 尚未同步的寫入不會以 B 的身分送出，A 重新登入後仍會送出
- [x] S3.3 比較登出流程的做法並選定一種，不會讓使用者在不知情下失去未同步的修改

**S4 快取完整性**（iOS）
- [x] S4.1 監聽整個行事曆，首次下載完成後，離線時能看到任何一個月份
- [x] S4.2 首次下載完成前，App 能區分「這天沒有安排」與「還沒下載」。離線重開後也能區分：監聽回傳的 `downloaded`（見 [ADR-0009](adr/0009-sync-status-and-downloaded-state.md)）

## Phase 1 — Personal Meal Plan
- [x] 登入：Email + 密碼。Apple、Google 與訪客登入在 Phase 3
- [x] 第一次登入時建立行事曆，基礎 Security Rules
  - [x] 伺服器確認沒有行事曆才建立 `calendars/{uid}`；只有空快取時繼續等，不建立
  - [x] 兩支手機同時第一次登入，兩邊都進入同一本，先建立的內容不被覆寫
  - [x] 已下載的行事曆離線重開時直接顯示；剛建立的等伺服器確認後才算就緒
  - [x] 登出或換帳號時忽略舊的回呼；同一帳號改名字不會重新建立
  - [x] 註冊時的名字在 Auth 更新前就能用；拿不到名字時用「成員」
  - [x] Security Rules Emulator 測試：只能建立自己的行事曆，自己是唯一的 Owner；已存在時不能再建立
  - [x] iOS 模擬器接 Emulator 實跑「註冊 → 建立 → 離線重開」（`npm run emulators` + `npm run start:emulator`，2026-12-29 通過）
- [x] 月曆、今日卡片、單日彈窗（UI）
- [x] 餐點 CRUD（類型、背景色、名稱、清單項目）
- [x] 購物行程 CRUD（名稱、選填日期、清單項目）
- [x] 刪除後可以復原：刪除餐點、購物行程、清單項目後顯示「復原」約 6 秒（UI，見 [ADR-0003](adr/0003-conflict-and-rejected-write-policy.md) 第 4 點）
- [x] 同步狀態列與未同步標示（UI）
  - [x] 資料層：監聽回傳 `upToDate`、`lastSyncedAt`（PR #4，用法見 [ADR-0009](adr/0009-sync-status-and-downloaded-state.md)）
  - [x] 狀態列本身（UI）：改成「對面坐誰？」標題下的一行灰色小字（見 [ADR-0013](adr/0013-last-sync-line-on-members-page.md)；2026-12-30 在 Android 模擬器接 Emulator 確認「已同步」與斷線後的「上次同步 HH:mm」）
- [x] Security Rules Emulator 測試：客戶端無法真正刪除文件；正常操作（建立、編輯、勾選、移除項目、刪除、在刪除過的那天重新建立）不會被拒（`npm run test:rules`，餐點與購物行程）
- [x] 外觀設定（見 [ADR-0005](adr/0005-appearance-settings.md)）
  - [x] Schema 調整：`MealColor` 維持 5 個，`color1` 是白色；新增 `MealIcon`、`CalendarLook`。同步更新 `src/model/mealPlan.ts`、`firestore.rules`
  - [x] 主題顏色（背景、自己、其他成員）；沒選過的用預設值（`src/data/themeColors.ts`）
  - [x] 所有個人設定（主題顏色、「沒取名字的計畫顯示類型名稱」）改存 `users/{uid}/settings/personal`，登入後自動還原（見 [ADR-0005](adr/0005-appearance-settings.md)）：資料層、設定頁改用監聽，Security Rules 只允許本人讀寫，並加上 Emulator 測試（`src/data/personalSettings.ts`、`test/personalSettings.test.ts`；2026-12-30 在 iOS 模擬器接 Emulator 實跑「改設定 → 登出 → 登入還原」通過）
  - [x] 共用外觀：餐點類型的圖示與顏色、清單底色寫入 `settings/look`；選了已被使用的圖示時兩個類型互換（`src/data/look.ts`）
  - [x] 恢復原本樣子
    - [x] 資料層：`resetLook` 與 `replaceThemeColors`
    - [x] 按鈕與 Undo（UI）
  - [x] 設定頁（UI）
  - [x] Security Rules Emulator 測試：Owner 與 Editor 可以改 `settings/look`，圖示必須是 `MealIcon` 的值（`test/look.test.ts`）
  - [x] 成員頭像：名字的第一個字、科摩多龍、科摩多龍玩偶、Iri，存在 `members[uid].picture`，所有成員都看得到（見 [ADR-0012](adr/0012-member-pictures.md)）。資料層、Security Rules 與 Emulator 測試已完成（`setMyPicture`、`test/memberChanges.test.ts`），待實機確認
  - [x] 清單背景每個人各自設定，對方只在你的餐點上看到你的顏色，存在 `members[uid].listColors`（見 [ADR-0014](adr/0014-personal-list-backgrounds.md)）。資料層、Security Rules 與 Emulator 測試（`setMyListColor`、`replaceMyListColors`）；2026-12-30 在 Android 模擬器接 Emulator 確認：Mia 改了顏色，Leo 的設定不變，打開 Mia 的餐點看到 Mia 的顏色
  - [x] 設定頁的「支援」連到 https://calendar.irilia.app/about （頁面還沒上線）

## Phase 2 — Sharing
- [x] 用 email 邀請與接受邀請
  - [x] 資料層：`src/data/invites.ts` 寄出、再次邀請、取消、Owner 的邀請列表、受邀者的待接受邀請、接受（`npm run test:rules`）
  - [x] 第一次登入先向伺服器查寄給自己的邀請；有邀請時 `useMyCalendar` 回傳 `invited`，等使用者選擇接受或建立自己的行事曆，不自動接受
  - [x] 接受前重新整理登入狀態，email 剛驗證過也能接受；未驗證時 `accept` 以 `EmailNotVerifiedError` 拒絕
  - [x] 邀請畫面、受邀畫面與「請先驗證 email」（UI）：成員頁的邀請表單，送出前重新整理登入狀態，未驗證時提示先驗證（PR #18）；第一次登入有邀請時的受邀畫面，未驗證時提示並可重寄連結（PR #16）
  - [x] 重寄驗證信的狀態與等待時間（PR #19，見 [ADR-0006](adr/0006-email-invites-and-joining.md)「email 驗證」）
    - [x] 資料層：`resendVerification()` 回傳 `sent`／`alreadyVerified`／`tooSoon`／`offline`／`signedOut`／`failed`，兩次之間等一分鐘，每個帳號分開計算；`verificationRetryAfterMs()` 給倒數用（`src/auth/verificationEmail.test.ts`）
    - [x] 受邀畫面與邀請表單改用它，寄出時提醒看垃圾郵件，按鈕顯示倒數（UI）
  - [x] 從第二位使用者的角度調整登入與加入的流程（#17，見 [ADR-0006](adr/0006-email-invites-and-joining.md)「邀請流程的畫面」）
    - [x] 只有自己一人時，顯示自己的 email 與「請對方用這個 email 邀請你」（成員頁的邀請表單下方）
    - [x] 受邀畫面一打開就顯示 email 是否已驗證；註冊表單提醒用被邀請的 email 註冊；歡迎頁直接分成「建立帳號」與「我已經有帳號」
    - [x] Owner 未驗證時，邀請表單先提示驗證；送出後提醒自己告訴對方用哪個 email 註冊
  - [x] 已有行事曆的使用者收到新邀請時的提示，接受後關閉自己那本、不合併（#20）
    - [x] 資料層：`useInvitesForMe` 列出寄給自己的待接受邀請；`switchToInvitedCalendar` 一個 batch 加入對方、關閉只有自己一人的那本（或退出別人的那本）、取消那本的待接受邀請；自己那本還有其他成員時拒絕；退出後重新打開自己那本；Security Rules 允許 Owner 關閉、重新打開，已關閉的不能加入（`test/switchCalendar.test.ts`）
    - [x] 提示卡與加入前的確認（UI）：月曆上方的提示卡、「之後再說」、確認對話框與各種失敗的說明；換過去還沒得到伺服器回覆時，`watchMyCalendar` 保留目前這本（`src/calendar/switchTracker.ts`）。已在 Android Emulator 實際換過一次：邀請改成 accepted、自己那本 `closedAt`、對方那本多一位成員
  - [x] 邀請碼：用其他 email 或沒驗證 email 也能接受邀請（[ADR-0010](adr/0010-invite-codes.md)）
    - [x] Security Rules 與資料層：`inviteCodes`、`findInviteByCode`，用過、取消或重新邀請後失效（`test/inviteCodes.test.ts`）
    - [x] 畫面：成員頁顯示與輸入邀請碼、受邀畫面「改用邀請碼」、分享訊息附上邀請碼
    - [x] 已在 iOS 模擬器（Firebase Emulator）實際加入一次：沒驗證、email 也不相符的帳號貼上全形邀請碼，換到對方的行事曆
    - [x] 訪客用邀請碼加入，之後建立帳號：仍在同一本行事曆，邀請者看到註冊的名字（iOS 模擬器）
    - [x] 發布前先部署 `firestore.rules`
- [x] Owner / Editor / Viewer 權限
  - [x] 資料層：`listenCalendar` / `useCalendar` 回傳成員列表與自己的角色，角色改變時跟著更新；`can(role, action)` 對應 [ADR-0004](adr/0004-meal-plan-data-model-and-sharing.md) 權限表，Emulator 測試確認它和 Security Rules 一致（`test/roles.test.ts`）
  - [x] 畫面依角色顯示或隱藏編輯（UI，用 `can()`）：單日彈窗、清單、待辦分頁與成員頁，Viewer 看得到但沒有修改的入口（`DayPopup`、`MealListScreen`、`todos`、`MembersScreen` 測試）
- [x] 替其他成員安排餐點
  - [x] 資料層：`planMeal` 的 `ownerUid` 可以是其他現任成員；`mealsByDay` 把餐點整理成「每天 → 每位現任成員的那一餐」，被移出成員的餐點不給座位
  - [x] Security Rules Emulator 測試：Owner／Editor 替別人排餐、改、勾選、刪除；可以替 Viewer 排餐但 Viewer 不能改；餐點不能轉給別人；不能替被移出的成員新排餐點，也不能把他已刪除的餐點排回來（`test/arrangeMeals.test.ts`）
  - [x] 畫面：別人的座位可以排餐、空座位才顯示「安排餐點」（UI，單日彈窗與今日卡片）
- [x] 改變角色與停止共用
  - [x] 資料層：`src/data/memberChanges.ts` Owner 改角色（只接受 Editor、Viewer）、停止共用（同一個 batch 移除成員並把他接受過的邀請改成 `cancelled`）、Editor 與 Viewer 自己退出（`npm run test:rules`）
  - [x] 退出或被移出時，開著的 App 在伺服器確認後重新開始：有待接受的邀請就等使用者選，否則打開或建立自己的行事曆
  - [x] 成員列表上的改角色、停止共用與退出（UI）
- [x] Security Rules Emulator 測試：邀請只能由相同且已驗證的 email 使用一次；Viewer 無法寫入；被移出的成員讀不到新資料，既有資料保留；三位成員也能正常運作（`test/sharing.test.ts`）
- [ ] 被移出的成員手機上已下載的內容仍可唯讀查看，並只收到一次說明
  - [x] 資料層：`watchMyCalendar` 發現被移出時記在手機上（在這支手機上自己退出的不算，重開時快取沒有行事曆文件也找得到），停在 `removed` 狀態直到使用者往下走；`useRemovedCalendars` 給出只出現一次的說明，`readRemovedCalendar` 從快取唯讀讀出舊的餐點與清單；快取不見時回傳空的內容（`npm test`、`test/removedCalendars.test.ts`）
  - [ ] 說明與唯讀查看的畫面（UI）
- [x] 共用外觀對所有成員生效；Viewer 只能看共用外觀，仍可改自己的主題顏色（兩台 iOS 模擬器接 Emulator，Owner 與 Viewer 實跑，2026-12-30 通過）
- [x] Security Rules Emulator 測試：Viewer 與非成員不能改 `settings/look`（`test/look.test.ts`）

## Phase 3 — Product Features
- [ ] Apple 與 Google 登入（見 [ADR-0015](adr/0015-apple-and-google-sign-in.md)；隱藏 email 的人用邀請碼接受邀請，見 [ADR-0010](adr/0010-invite-codes.md)）
  - [x] 登入流程與按鈕，註冊、登入與訪客建立帳號共用（`npm test`）
  - [ ] Firebase 主控台啟用 Apple 與 Google、Android 加上 SHA-1，重新下載兩份設定檔，填入 `src/auth/googleClient.ts`
  - [ ] iPhone 實機：Apple（含隱藏 email）、Google
  - [ ] Android：Google
- [x] 訪客登入（Firebase 匿名登入，不必先註冊就能用自己的行事曆，見 [ADR-0011](adr/0011-guest-accounts.md)）
  - [x] 之後可以綁定 email 變成正式帳號，原本的行事曆照舊（`linkWithCredential`）
  - [ ] 綁定 Apple 或 Google（程式已完成，和上面的登入一起在實機確認）
  - [x] 要綁定的 email 已經有帳號時，請使用者換 email，或登出後改用那個帳號
  - [x] 訪客沒有 email，不能邀請別人，想邀請時引導先綁定帳號；可以用邀請碼加入別人的行事曆（[ADR-0010](adr/0010-invite-codes.md)）
  - [x] 訪客沒綁定就登出或換手機，會回不去原本的行事曆；登出前要提醒
- [ ] [服務條款](legal/terms-of-service.md)與[隱私權政策](legal/privacy-policy.md)定稿，並在註冊與設定頁放連結。匯出資料、刪除行事曆但保留帳號不做在 App 裡，政策寫明請來信處理
- [ ] 在 App 內刪除帳號（上架必要條件）
  - 兩個平台都要求
    - [ ] 設定頁有容易找到的「刪除帳號」，說明會刪掉什麼、需要多久，確認後送出
    - [ ] 刪除帳號和相關資料，不能只是停用。依法必須保留的資料要在政策裡說明
    - [ ] 訪客帳號也能刪除
  - Apple（[5.1.1(v)](https://developer.apple.com/support/offering-account-deletion-in-your-app/)）
    - [ ] 不能要求使用者寄信或聯絡客服才能刪除。可以重新驗證身分，也可以由我們手動處理，但要告知需要多久，完成後通知
    - [ ] 使用者分享給別人的內容也要刪除，包括他在共用行事曆裡的安排與清單
    - [ ] 用 Apple 登入的帳號，刪除時撤銷 token（Firebase `revokeToken`）。要先在 Firebase 的 Apple 登入設定填 Services ID、Team ID、Key ID 和私密金鑰；`.p8` 金鑰只能下載一次，不要放進 repo
  - Google Play（[帳號刪除規定](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en)）
    - [ ] 另外提供公開網頁，讓已移除 App 的人也能申請刪除。網頁要有 App 或開發者名稱和明顯的刪除說明，可以用來信申請
    - [ ] 在 Play Console 的 Data safety 表單填寫資料刪除問題與網頁連結
  - 實作
    - [ ] 決定由誰執行刪除：Security Rules 不讓客戶端真正刪除文件，所以要用 Cloud Function，或 App 送出申請後由我們執行 script
    - [ ] 決定 Owner 刪除帳號時，還有其他成員的行事曆怎麼處理（現在不能轉讓 Owner）
    - [ ] 刪除範圍：Auth 帳號、自己的行事曆（含已關閉的）與底下的餐點、購物行程和外觀、別人行事曆裡自己的內容與成員資料、寄出和收到的邀請、個人設定（`users/{uid}/settings/personal`）。刪除行事曆文件不會一起刪除子集合
    - [ ] Firebase 刪除帳號需要最近登入過，太久沒登入時先請使用者重新登入
    - [ ] 刪除後清掉手機上的快取並登出
- [x] 授權頁（Licenses）

## Phase 4 — Hardening
- [ ] Security Rules Emulator Tests 補強
- [x] Android 上執行 `npm run test:phase0 -- android`（2026-12-29，Android 17 模擬器，20 項全部通過，耗時 194 秒）
- [ ] 多裝置 E2E Tests
- [ ] 離線及同步失敗測試
- [ ] Firestore 用量監控
- [ ] CI/CD 與正式部署
- [ ] 上架前的共同準備
  - [ ] Phase 3 的「在 App 內刪除帳號」與條款、政策都已完成
  - [ ] 隱私權政策、服務條款、刪除帳號說明與客服聯絡方式都有公開網址，不用登入就能看
  - [ ] 正式的 Firebase 專案啟用 Anonymous 登入、部署 `firestore.rules`，並確認驗證信能正常寄達
  - [ ] 如果 Firebase 要寄信給用 Apple 隱藏 email 的人，先在 Apple 的 [Private Email Relay](https://developer.apple.com/help/account/configure-app-capabilities/configure-private-email-relay-service/) 登記寄件地址 `noreply@irilia-calendar.firebaseapp.com`
  - [ ] 決定版本號規則；正式簽署的 Release 版在實機上走過主要流程，確認沒有開發用的權限與設定
  - [ ] 商店名稱、說明、關鍵字、分類與螢幕截圖（繁體中文、英文）
  - [ ] 給審查人員的測試帳號：email 已驗證，行事曆裡有內容，並附上共用功能的操作說明
- [ ] App Store 上架
  - [ ] Apple Developer Program、App ID（`com.irilia.calendar`）與 App Store Connect 的 App 紀錄
  - [ ] 用 TestFlight 給家人試用後再送審
  - [ ] 填寫 App 隱私權資訊（[App Privacy](https://developer.apple.com/app-store/app-privacy-details/)），內容與隱私權政策一致
  - [ ] 填寫年齡分級與加密出口合規
  - [ ] 如果在歐盟上架，申報是否為 [DSA 的 trader](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/)；是的話會公開地址、電話與 email
  - [ ] 對照[審查準則](https://developer.apple.com/app-store/review/guidelines/)：
    - [ ] 4.8：提供 Google 登入時，也要有符合條件的替代登入方式（Apple 登入）
    - [ ] 1.2：使用者能分享內容的 App 要能過濾、檢舉與封鎖。確認只在受邀成員之間共用時是否適用，以及陌生人寄來的邀請怎麼擋
  - [ ] 送審並發布
- [ ] Google Play 上架
  - [ ] Play Console 開發者帳號與 App 紀錄（`com.irilia.calendar`）
  - [ ] 建置 AAB，設定 Play App Signing，並把 Play 的 App 簽署金鑰 SHA-1 加到 Firebase。它和開發版的 SHA-1 不同，沒加的話，從商店安裝的版本無法用 Google 登入
  - [ ] 確認 target API level 符合[目前的要求](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en)（2026-12-30 查詢時是 36 以上，專案目前是 37）
  - [ ] 決定要不要關閉 `allowBackup`，避免手機備份包含行事曆內容
  - [ ] 填寫 [App content](https://support.google.com/googleplay/android-developer/answer/9859455?hl=en)：隱私權政策、Data safety（含刪除帳號網址）、廣告、目標年齡、內容分級、測試帳號
  - [ ] 封閉測試：2023-11-13 之後建立的個人帳號，要有[至少 12 位測試者連續參加 14 天](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)，才能申請正式發布。儘早開始找人
  - [ ] 申請正式發布權限、送審並發布

## 暫不排入
- Email 連結登入
- 一個使用者參加多個行事曆
- 超過兩人的成員介面（後端已支援，見 [ADR-0004](adr/0004-meal-plan-data-model-and-sharing.md)）
- 重複餐點、時段與時區
