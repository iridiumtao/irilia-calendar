# ADR-0001: MVP 分階段開發，先驗證離線同步再做功能

**Date**: 2026-12-29
**Status**: accepted
**Deciders**: 歐東 Iridium

## Context

Irilia Calendar 是兩人共用的餐點行事曆，附帶購物清單。每人每天記一餐（自己煮、外食、吃剩菜、還不確定），每餐有一張由字串組成的待辦清單；購物行程可以有日期，也可以先不排日期。前端先以兩人設計，後端要能直接支援家庭多人。

離線衝突、成員移除與帳號快取隔離如果太晚驗證，可能得回頭修改資料模型。決定當下已完成 Expo 專案與 React Native Firebase 設定。

## Decision

我們依 Phase 0 到 Phase 4 的順序開發：先做技術驗證，再依序完成個人餐點行事曆、共用、產品功能與強化上線。

Firebase SDK 選型見 [ADR-0002](0002-native-firebase-offline-persistence.md)，衝突與寫入被拒的行為見 [ADR-0003](0003-conflict-and-rejected-write-policy.md)，資料模型與共用權限見 [ADR-0004](0004-meal-plan-data-model-and-sharing.md)。

### Phase 0 — Technical Spike

Phase 0 只驗證 Firestore 本身會怎麼做，也就是可能逼我們改資料模型的不確定性。我們自己的 Security Rules 對不對，隨 Phase 1、2 的 Emulator 測試驗證。

測試在 Firestore Emulator 與 iOS 模擬器上執行，全部要能用一個指令、30 分鐘內自動跑完。這台 Mac 沒有 Android SDK，Android 的驗證移到 Phase 4。

測試指令是 `npm run test:phase0`，見 [README](../../README.md#phase-0-測試)。2026-12-29 在 iOS 27.3 模擬器上全部通過，耗時 137 秒。Android 於 2026-12-29 在 Android 17 模擬器上全部通過，耗時 194 秒（見 Phase 4）。

- [x] Expo Development Build + React Native Firebase（iOS，見 ADR-0002）
- [x] 離線 CRUD 與 App 重啟測試（iOS，見 ADR-0002）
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
- [x] S4.2 首次下載完成前，App 能區分「這天沒有安排」與「還沒下載」。離線重開後也能區分：監聽回傳的 `downloaded`（見下方風險）

### Phase 1 — Personal Meal Plan
- [x] 登入：Email + 密碼。Apple、Google 與 Email 連結延後到 MVP 之後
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
- [ ] 刪除後可以復原：刪除餐點、購物行程、清單項目後顯示「復原」約 6 秒（UI，見 [ADR-0003](0003-conflict-and-rejected-write-policy.md) 第 4 點）
- [ ] 同步狀態列與未同步標示（UI）
  - [x] 資料層：監聽回傳 `upToDate`、`lastSyncedAt`（PR #4，用法見下方風險「首次下載與離線重開分不清」）
  - [ ] 狀態列本身（UI）
- [x] Security Rules Emulator 測試：客戶端無法真正刪除文件；正常操作（建立、編輯、勾選、移除項目、刪除、在刪除過的那天重新建立）不會被拒（`npm run test:rules`，餐點與購物行程）
- [ ] 外觀設定（[ADR-0004](0004-meal-plan-data-model-and-sharing.md) 外觀設定）
  - [x] Schema 調整：`MealColor` 維持 5 個，`color1` 是白色；新增 `MealIcon`、`CalendarLook`。同步更新 `src/model/mealPlan.ts`、`firestore.rules`
  - [x] 主題顏色（背景、自己、其他成員）存在手機上，依 uid 分開（`src/data/themeColors.ts`）
  - [x] 共用外觀：餐點類型的圖示與顏色、清單底色寫入 `settings/look`；選了已被使用的圖示時兩個類型互換（`src/data/look.ts`）
  - [x] 恢復原本樣子
    - [x] 資料層：`resetLook` 與 `themeColorsFile(...).clear()`
    - [x] 按鈕與 Undo（UI）
  - [ ] 設定頁（UI）
  - [x] Security Rules Emulator 測試：Owner 與 Editor 可以改 `settings/look`，圖示必須是 `MealIcon` 的值（`test/look.test.ts`）

### Phase 2 — Sharing
- [x] 用 email 邀請與接受邀請
  - [x] 資料層：`src/data/invites.ts` 寄出、再次邀請、取消、Owner 的邀請列表、受邀者的待接受邀請、接受（`npm run test:rules`）
  - [x] 第一次登入先向伺服器查寄給自己的邀請；有邀請時 `useMyCalendar` 回傳 `invited`，等使用者選擇接受或建立自己的行事曆，不自動接受
  - [x] 接受前重新整理登入狀態，email 剛驗證過也能接受；未驗證時 `accept` 以 `EmailNotVerifiedError` 拒絕
  - [x] 邀請畫面、受邀畫面與「請先驗證 email」（UI）：成員頁的邀請表單，送出前重新整理登入狀態，未驗證時提示先驗證（PR #18）；第一次登入有邀請時的受邀畫面，未驗證時提示並可重寄連結（PR #16）
  - [x] 重寄驗證信的狀態與等待時間（PR #19，見 ADR-0004「email 驗證」）
    - [x] 資料層：`resendVerification()` 回傳 `sent`／`alreadyVerified`／`tooSoon`／`offline`／`signedOut`／`failed`，兩次之間等一分鐘，每個帳號分開計算；`verificationRetryAfterMs()` 給倒數用（`src/auth/verificationEmail.test.ts`）
    - [x] 受邀畫面與邀請表單改用它，寄出時提醒看垃圾郵件，按鈕顯示倒數（UI）
  - [x] 從第二位使用者的角度調整登入與加入的流程（#17，見 ADR-0004「邀請流程的畫面」）
    - [x] 只有自己一人時，顯示自己的 email 與「請對方用這個 email 邀請你」（成員頁的邀請表單下方）
    - [x] 受邀畫面一打開就顯示 email 是否已驗證；註冊表單提醒用被邀請的 email 註冊；歡迎頁直接分成「建立帳號」與「我已經有帳號」
    - [x] Owner 未驗證時，邀請表單先提示驗證；送出後提醒自己告訴對方用哪個 email 註冊
  - [x] 已有行事曆的使用者收到新邀請時的提示，接受後關閉自己那本、不合併（#20）
    - [x] 資料層：`useInvitesForMe` 列出寄給自己的待接受邀請；`switchToInvitedCalendar` 一個 batch 加入對方、關閉只有自己一人的那本（或退出別人的那本）、取消那本的待接受邀請；自己那本還有其他成員時拒絕；退出後重新打開自己那本；Security Rules 允許 Owner 關閉、重新打開，已關閉的不能加入（`test/switchCalendar.test.ts`）
    - [x] 提示卡與加入前的確認（UI）：月曆上方的提示卡、「之後再說」、確認對話框與各種失敗的說明；換過去還沒得到伺服器回覆時，`watchMyCalendar` 保留目前這本（`src/calendar/switchTracker.ts`）。已在 Android Emulator 實際換過一次：邀請改成 accepted、自己那本 `closedAt`、對方那本多一位成員
- [x] Owner / Editor / Viewer 權限
  - [x] 資料層：`listenCalendar` / `useCalendar` 回傳成員列表與自己的角色，角色改變時跟著更新；`can(role, action)` 對應 ADR-0004 權限表，Emulator 測試確認它和 Security Rules 一致（`test/roles.test.ts`）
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

### Phase 3 — Product Features
- [ ] 帳號刪除及資料匯出
- [ ] 真正刪除行事曆但保留帳號（目前加入別人時只會關閉自己那本，資料留著，見 ADR-0004「關閉自己的行事曆」）
- [ ] 授權頁（Licenses）

### Phase 4 — Hardening
- [ ] Security Rules Emulator Tests 補強
- [x] Android 上執行 `npm run test:phase0 -- android`（2026-12-29，Android 17 模擬器，20 項全部通過，耗時 194 秒）
- [ ] 多裝置 E2E Tests
- [ ] 離線及同步失敗測試
- [ ] Firestore 用量監控
- [ ] CI/CD 與正式部署

### 暫不排入
- 一個使用者參加多個行事曆
- 超過兩人的成員介面（後端已支援，見 ADR-0004）
- 重複餐點、時段與時區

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
- **首次下載與離線重開分不清**（已處理）：`serverConfirmed` 只記得這次訂閱有沒有收到伺服器快照，App 離線重開後會是 false。因此監聽另外回傳三個欄位，餐點與採買清單各自一份：
  - `upToDate`：最新的快照來自伺服器，而且這支手機的修改都已被確認（`!fromCache && !hasPendingWrites`）。
  - `lastSyncedAt`：這支手機上次處於 `upToDate` 的時間，重開後仍保留；從沒同步過是 `null`。同步中每次快照都更新記憶體裡的時間，但最多每分鐘寫入一次；離開同步（變成離線或有未確認的修改）時立刻寫入。App 在同步中被關掉，最多少記一分鐘。
  - `downloaded`：等於 `lastSyncedAt !== null`。空白狀態用它判斷「這天沒有安排」或「還沒下載」。
  - 同步狀態列：`upToDate` 時不顯示；否則顯示「上次同步 HH:mm」，`lastSyncedAt` 是 `null` 時顯示「還沒同步過」。UI 合併餐點與採買清單：兩者都 `upToDate` 才算最新，時間取較早的那個。Firestore 要過一小段時間才會發現自己離線，所以這是最後一次確認同步的時間，不是精確的斷線時間。
  - 儲存：用 `expo-file-system` 在文件資料夾裡每個 Firebase app、使用者、行事曆、清單各存一個 ISO 時間文字檔（Expo 本來就內含，沒有新增原生模組）。Firebase app 也是路徑的一部分，因為 Emulator 模式用自己的 app，在那裡登出不能清掉正式帳號的時間。登出時先 `terminate` 停掉所有監聽，再清掉該 app 的時間，最後清 Firestore 快取，避免監聽在清除後又寫回去。
  - 驗收：Emulator 測試涵蓋首次下載、離線重開、未確認的修改與登出清除；實機上的離線重開，等空白狀態與同步狀態列接上後再一起驗收。已知限制：時間寫入失敗只影響下次啟動，該次會顯示較舊的時間或「還沒同步過」，直到連上線。
- **資料結構還會小改**：測試資料的形狀集中在 `e2e/phase0/model.mjs`，schema 調整時一併更新，並重跑 `npm run test:phase0`。
