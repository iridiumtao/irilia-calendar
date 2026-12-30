# ADR-0004: 餐點行事曆的資料模型與共用權限

**Date**: 2026-12-29
**Status**: accepted
**Deciders**: 歐東 Iridium

## Context

UI 設計見 [Meal plan app design](https://claude.ai/artifact/JcMqnAZB5UDVc4vpSTaur6)。使用者在月曆上看到每天自己和對方吃什麼（自己煮、外食、吃剩菜、還不確定），點開一天可以安排餐點，每餐有一張由字串組成的清單（步驟或食材）。另有購物行程，可以排在某天，也可以先不排日期。

PR #22 把畫面上的用詞放寬，不只限於吃飯與購物：餐點在畫面上叫「安排」（plan），購物行程叫「清單」（list），「購物」分頁改名「待辦」（To-Dos）。資料模型與程式裡的名稱不變（`meals`、`trips`、`Meal`、`Trip`、`MealType`），本文件仍用「餐點」「購物行程」指這兩種文件。

- 前端以兩人設計，後端要直接支援家庭多人，之後只換 UI。
- 一個使用者目前只參加一個行事曆，多個行事曆之後再考慮。
- Viewer 只能看，不能做任何修改，包括勾選項目。
- 停止共用就是移除存取權：資料保留，被移出的人看不到之後的新內容。
- 登入方式由 Firebase Authentication 處理。

## Decision

### 集合

```
calendars/{calendarId}                    // 自己建立的那本，calendarId 是自己的 uid
calendars/{calendarId}/meals/{date}_{ownerUid}
calendars/{calendarId}/trips/{autoId}
calendars/{calendarId}/settings/look
invites/{calendarId}_{email}
```

```ts
enum Role {
  Owner = 'owner',
  Editor = 'editor',
  Viewer = 'viewer',
}

enum MealType {
  Cook = 'self cook',
  EatOut = 'eat out',
  Leftovers = 'leftovers',
  NotSure = 'not sure',
}

// Stored as a token, so members can change the palette without migrating meals.
// Color1 is white and stays white; CalendarLook.listColors maps the other four to actual colors.
enum MealColor {
  Color1 = 'color1',
  Color2 = 'color2',
  Color3 = 'color3',
  Color4 = 'color4',
  Color5 = 'color5',
}

type ListColor = Exclude<MealColor, MealColor.Color1>;

// The 16 icons in the design. Stored as an id; the app draws it.
enum MealIcon {
  Pot = 'pot',
  Pan = 'pan',
  ChefHat = 'hat',
  Bowl = 'bowl',
  Fork = 'fork',
  Pizza = 'pizza',
  Burger = 'burger',
  Drink = 'cup',
  Container = 'box',
  Fridge = 'fridge',
  Takeout = 'takeout',
  Apple = 'apple',
  Nose = 'nose',
  Paw = 'paw',
  Question = 'ask',
  Heart = 'heart',
}

type HexColor = string;                  // '#RRGGBB'

enum InviteStatus {
  Pending = 'pending',
  Accepted = 'accepted',
  Cancelled = 'cancelled',
}

type Calendar = {
  ownerUid: string;
  memberUids: string[];                  // 查詢「我參加的行事曆」與 Security Rules
  members: Record<string, {
    role: Role;
    name: string;                        // 加入時取自 Auth 的顯示名稱
    joinedAt: Timestamp;
  }>;
  closedAt?: Timestamp | null;           // Owner 為了加入別人的行事曆而關閉這本；沒有這個欄位等同 null
};

type Meal = {
  date: string;                          // 'YYYY-MM-DD'，當地日期，沒有時段與時區
  ownerUid: string;                      // 這一餐是誰的，不一定是建立者
  type: MealType;
  backgroundColor: MealColor;            // color1 是白色（沒有底色），建立時的預設值
  name: string;                          // 可以是空字串
  items: Record<string, Item>;           // key 是客戶端產生的隨機 ID
  deletedAt: Timestamp | null;
  deletedBy: string | null;
  updatedBy: string;
  updatedAt: Timestamp;
};

type Trip = {
  ownerUid: string;
  name: string;                          // 可以是空字串
  date: string | null;                   // null 是「還沒排日期」
  items: Record<string, Item>;
  deletedAt: Timestamp | null;
  deletedBy: string | null;
  updatedBy: string;
  updatedAt: Timestamp;
};

type Item = {
  text: string;                          // 沒有 text 的項目不顯示（見 ADR-0003）
  done: boolean;
  addedAt: Timestamp;                    // 客戶端時間，只用來排序
};

// 共用外觀，整個行事曆一份。文件不存在時用 App 內建的預設值。
type CalendarLook = {
  types: Record<MealType, { icon: MealIcon; color: HexColor }>;
  listColors: Record<ListColor, HexColor>; // color1 固定白色，不存
  updatedBy: string;
  updatedAt: Timestamp;
};

type Invite = {
  calendarId: string;
  email: string;                         // 一律存小寫
  role: Role.Editor | Role.Viewer;
  invitedBy: string;
  invitedByEmail: string;                // 邀請者已驗證的 email，讓受邀者看得出是誰邀請的
  status: InviteStatus;
  acceptedBy?: string;                   // 接受邀請的 uid
  createdAt: Timestamp;
};
```

- Firestore 存的是 enum 的字串值。Security Rules 只接受列出的值，所以新增 enum 值時，要先部署 Security Rules，再發布會寫入新值的 App。

### 每人每天一餐
餐點的文件 ID 是 `{date}_{ownerUid}`，「每人每天最多一餐」由文件 ID 保證，不靠程式檢查。多人時每位成員各自一份，不需要改模型。

### 不儲存的資料
頭像字母、未同步標示、同步狀態、「下一個空白日」、月曆上與自己相同就隱藏的對方類型，都從既有資料與快照的 metadata 算出。主題顏色存在手機上，不進 Firestore（見「外觀設定」）。

### 外觀設定
設定頁分成兩種：

| 設定 | 存在哪裡 | 誰看得到 |
|---|---|---|
| 主題顏色：背景、自己的顏色、其他成員的顏色 | 手機上，依登入的 uid 分開存 | 只有自己 |
| 每種餐點類型的圖示與顏色、四個清單底色 | `calendars/{cid}/settings/look` | 所有成員 |

- **主題顏色**只影響自己看到的畫面，不需要同步，也不必寫 Security Rules。成員的顏色以 uid 為 key，自己也在內；沒設定過的成員依 `joinedAt` 排序給預設色。換手機或重裝 App 後會回到預設值，接受這個缺口。
- **共用外觀**整個行事曆一份，誰改都是改給所有人。已經設定上去的餐點，在對方的手機上也顯示同樣的圖示與底色。修改時用 `update()` 逐欄位寫入（例如只寫「自己煮」的圖示），兩人同時改不同的類型都會保留；同一欄位後到的贏（ADR-0003）。
- **圖示不重複**：選了另一個類型正在用的圖示時，兩個類型互換，兩個欄位在同一次 `update()` 寫入。兩人同時離線互換，可能有兩個類型用同一個圖示；畫面仍能顯示，再換一次即可，接受這個缺口。
- 「恢復原本樣子」把共用外觀寫回預設值，主題顏色清掉；Undo 只在畫面上，不存。
- 顏色可以是任意 `#RRGGBB`，Security Rules 只檢查圖示是 `MealIcon` 的值，以及 key 只能是餐點類型與 `color2`～`color5`。App 讀到畫不出來的值時用預設值。
- 寫入用 `set(..., { merge: true })`：效果和逐欄位 `update()` 相同，第一次寫入時文件還不存在也能建立。
- 可自訂配色的預設值只有一份，在 `src/model/appearanceDefaults.ts`：第一次開啟、舊資料缺欄位、「恢復原本樣子」都用它，`src/ui/theme.ts` 的對應欄位也引用它。按鈕等固定介面色不在裡面，所以 `#4B635F` 的按鈕色和自己的預設成員色各有名稱。
- 預設值取自設計稿：背景 `#E8F3F1`、自己 `#4B635F`，其他成員依 `joinedAt` 從 `#EACAEE` 開始依序取色；四種類型的圖示依序是廚師帽、刀叉、保鮮盒、鼻子（設計稿的「自己煮」是鍋子，但在月曆的尺寸看起來像蟲，改成廚師帽，和 PR #15 的畫法一致）。主題顏色登出後保留，因為只有顏色而且已依 uid 分開。

### 讀取
- 用 `calendars where memberUids array-contains uid` 找到自己的行事曆。目前只會有一個；若因接受邀請而有兩個，顯示 `joinedAt` 最新的那個。已關閉（`closedAt` 不是 null）的不打開。
- 監聽整個 `meals` 與 `trips`，不按月份查詢，也不用 `deletedAt == null` 篩選，已刪除的文件在客戶端略過。這樣離線刪除的文件在同步前仍會出現在監聽結果裡，未同步標示才算得到它。兩人一年約 730 餐，加上已刪除的也夠小；首次下載完成後，離線時任何月份都完整。

### 長度限制
不設限制，表單與 Security Rules 都不檢查名稱長度、項目長度或項目數量。

Phase 4 之前，Security Rules 只檢查成員與角色、`updatedBy` 與 `updatedAt`、`ownerUid` 是成員（只在設定或更改時檢查，被移出成員的購物行程與未刪除的餐點仍可編輯）、餐點的文件 ID 等於 `{date}_{ownerUid}`、禁止真正刪除，以及 enum 值。其他欄位與型別不檢查，讓 schema 在上線前可以隨時調整；Phase 4 強化時再補上欄位與型別檢查（[`firestore.rules`](../../firestore.rules)）。

儲存前清掉被切半的 emoji（落單的 surrogate）。Spike 發現 JS SDK 遇到它會讓寫入卡在佇列，iOS 則會存成 `�`。

### 權限

| 動作 | Owner | Editor | Viewer |
|---|---|---|---|
| 查看餐點與購物行程 | ✓ | ✓ | ✓ |
| 建立、編輯、刪除任何成員的餐點與購物行程，勾選項目 | ✓ | ✓ | |
| 改共用外觀（餐點類型的圖示與顏色、清單底色） | ✓ | ✓ | |
| 邀請、改變角色、停止共用 | ✓ | | |
| 自己退出行事曆 | | ✓ | ✓ |
| 關閉、重新打開只有自己一人的行事曆 | ✓ | | |

- `ownerUid` 必須是目前的成員，在建立或更改 `ownerUid` 時檢查；被移出成員未刪除的餐點仍可編輯與刪除，已刪除的不能再寫入，以免排回一份沒有座位的餐點。購物行程沒有座位，被移出成員的購物行程不論是否刪除都照舊可以修改。
- 每次寫入都必須帶 `updatedBy == request.auth.uid` 與 `updatedAt == request.time`。
- 客戶端不能真正刪除文件。
- Owner 不能被移除、不能退出，也不能把 Owner 轉給別人；需要時在 MVP 之後再設計。
- 成員名稱與 `joinedAt` 只在加入時寫入。成員自己不能改；Owner 理論上也不該改，但規則還擋不住（見下一點）。`joinedAt` 決定成員打開哪本行事曆。
- 已知缺口（Phase 4 前接受）：Security Rules 無法取出「被改的是哪個成員」，所以 Owner 改角色時，只檢查只改了一位既有成員、不是 Owner 自己，不檢查寫進去的內容。Owner 因此也能寫入無效的角色、改那位成員的名字或 `joinedAt`（影響他有兩本行事曆時打開哪本），甚至把那一項換成不是 map 的值。只有行事曆的 Owner 做得到，所以先接受；要補上可以設成員人數上限，逐一檢查每位成員。客戶端讀成員資料時要能容忍格式不對的項目。

### 替其他成員安排餐點
情境：一個人知道對方今天要外食，或決定今晚煮給對方吃，直接排在對方的座位上。

- Owner 與 Editor 用 `planMeal` 帶對方的 `ownerUid`。餐點永遠是 `ownerUid` 那個人的，誰排的都一樣；之後改、勾選、刪除和自己的餐點相同。
- 不另存「是誰排的」。`updatedBy` 記最後修改的人，兩人時不是自己就是對方；需要更清楚時再加欄位。
- 可以替 Viewer 排餐（例如替不會用 App 的家人排），Viewer 看得到但不能改。
- 餐點不能轉給別人：`ownerUid` 和文件 ID 綁在一起，`editMeal` 也不送 `ownerUid`。要換人就在對方的座位重新排，再刪掉原本的。
- 畫面只給現任成員座位：`mealsByDay(meals, memberUids)` 依 `memberUids` 篩掉被移出成員的餐點。Security Rules 也不讓人替被移出的成員新排餐點，或把他已刪除的餐點排回來。
- 已知缺口（接受）：`planMeal` 寫入整份文件，在對方已經有餐點的那天再排一次，會整份取代，包括清單項目。畫面只在空座位提供「安排餐點」，已有餐點時改用編輯，所以只在對方的餐點還沒同步到這支手機時（例如任一邊離線）才會發生，依 ADR-0003 後到的贏。

### 邀請與加入
1. 第一次登入時，先查有沒有寄給自己 email 的邀請；沒有才建立自己的行事曆，自己是 Owner。
   - 只在伺服器確認沒有行事曆後，向伺服器查一次 `pending` 的邀請（不用快取，免得漏掉而多建一本）。有邀請時等使用者選：接受其中一份，或建立自己的行事曆。查詢失敗時顯示錯誤，可以重試，不會直接建立。
   - 已經有行事曆的人之後收到邀請（例如兩個人都先註冊了，才有一方邀請另一方）：`watchMyCalendar` 不會再查邀請，改由 `useInvitesForMe`（`listenMyInvites`）提示。接受用 `switchToInvitedCalendar`：加入對方的行事曆，並放棄目前這本，**不合併**，見「關閉自己的行事曆」。加入後因為 `joinedAt` 最新，打開的是新加入的那本。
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

### 關閉自己的行事曆
情境：兩個人沒先講好，都已經各自註冊，各有一本自己的行事曆。之後一方邀請另一方，被邀請的人要換到對方那本。我們不合併兩本行事曆（兩邊的餐點、購物行程和外觀設定都可能衝突），而是引導被邀請的人放棄自己那本。

- `switchToInvitedCalendar` 用一個 batch 完成：加入邀請的行事曆、邀請改成 `accepted`，再依目前這本的情況處理：
  - 自己是 Owner 且只有自己一人：寫入 `closedAt`，並把這本還沒被接受的邀請都改成 `cancelled`（例如兩人互相邀請時，另一份邀請指向的就是這本）。
  - 自己是 Owner 但還有其他成員：拒絕（`OwnCalendarSharedError`）。Owner 仍然不能退出或轉讓，關閉也會把其他人關在外面。
  - 自己是別人行事曆的 Editor 或 Viewer：同時退出那本。
- 關閉不是刪除：客戶端仍然不能真正刪除文件，餐點、購物行程都留著，只是 App 不再打開。Security Rules 只允許 Owner 在只有自己一人時，把開著的行事曆的 `closedAt` 設成現在，或把已關閉的改回 null，不能改其他欄位。已關閉的行事曆不能被加入，也不能再寄出或重送邀請。
- 同一個帳號的兩支手機：第一支換過去以後，第二支如果還停在舊畫面、又接受另一份邀請，它的 batch 會因為「關閉已關閉的行事曆」被拒而整筆失敗，使用者不會同時留在兩本行事曆裡。
- 另一支手機在查詢與送出之間新增的邀請：關閉後 Security Rules 不再接受新邀請，所以 batch 送出後再查一次、把剩下的待接受邀請改成 `cancelled`。這一步失敗（例如剛好斷線）時，剩下的邀請仍然無法接受，因為已關閉的行事曆不能加入。
- 之後退出加入的那本，又沒有其他行事曆時，`watchMyCalendar` 像第一次登入一樣先查邀請；建立自己的行事曆時會因為 `calendars/{uid}` 已存在而被拒，這時改成重新打開自己原本那本（`closedAt` 改回 null），裡面的內容和離開時一樣。
- 需要連線：要向伺服器查要取消的邀請，Security Rules 也要檢查邀請與已驗證的 email。接受前先重新整理登入狀態。
- 已知缺口（接受）：關閉的行事曆永遠留在 Firestore。真正刪除行事曆、但保留帳號，之後和 Phase 3 的刪除帳號一起設計（可能要 Cloud Function）。

### 邀請流程的畫面
從第二位使用者的角度（#17），會遇到三種情況：

- **還沒被邀請就先註冊**：照舊自動建立自己的行事曆，歡迎頁不多問「要建立還是加入」，大多數人第一次打開不知道怎麼選。只有自己一人時，在空的座位或首頁顯示自己的 email 與「要和別人一起用嗎？請對方用這個 email 邀請你」，讓對方邀請正確的 email。之後對方邀請時，就是下一種或第三種情況。
- **先被邀請才註冊**：受邀畫面一打開就依 `emailVerified` 顯示「先到 {email} 收信驗證，回來按加入」，不等按了失敗才說。註冊表單的 email 欄位下提醒「如果有人邀請你，請用對方邀請的 email 註冊」。歡迎頁直接分成「建立帳號」與「我已經有帳號」，新使用者少按一步。
- **兩邊都已經有自己的行事曆**：主畫面用 `useInvitesForMe` 顯示提示卡「{邀請者的 email} 邀請你一起用一本行事曆」，按鈕是「看看」與「之後再說」。加入前確認「加入後會改用 {邀請者} 的行事曆，你自己這本會關閉，不會合併」。「之後再說」只收起這一次，下次打開 App 還會出現，直到對方取消邀請。自己那本還有其他成員時不能加入，並說明原因（見「關閉自己的行事曆」）。

Owner 這邊：未驗證時，邀請表單先說「先到 {email} 收信驗證，才能邀請別人」，不等送出才跳錯誤；送出後提醒「請告訴 {email}，用這個 email 註冊 Irilia 就能加入」，因為 App 不會替他寄信。

不做：合併兩本行事曆、寄邀請信、邀請連結或邀請碼（見 Alternatives）、Google 登入（ADR-0001 排在 MVP 之後）。

### email 驗證
Security Rules 要求邀請者與受邀者的 email 都已驗證（`email_verified`）。驗證信由 Firebase 寄出，常被分到垃圾郵件。

- 重寄驗證信用 `resendVerification()`（PR #19）：先重新讀取帳號，已經驗證過就不寄，回傳 `alreadyVerified`，App 直接重試加入或送出邀請。寄出時回傳收件的 email，畫面一併提醒看垃圾郵件。
- 同一個帳號兩次之間至少等一分鐘（`RESEND_COOLDOWN_MS`），按鈕顯示倒數。註冊時寄的第一封也算；Firebase 回傳 `auth/too-many-requests` 時同樣開始等待；寄送失敗不算。Firebase 沒有公開它的確切限制，一分鐘不會讓人等太久，也能避免連按到被 Firebase 封鎖。
- 等待時間只存在記憶體，App 重開就重新計算，接受這個缺口；Firebase 自己的限制仍然有效，它的錯誤會變成 `tooSoon`。

### 停止共用
- Owner 用一個 batch 移除該成員，並把對應的邀請改成 `cancelled`。邀請用 `acceptedBy` 找；離線時從手機快取找，找不到就只移除成員，邀請列表上那份仍顯示已接受。已接受的邀請本來就不能再用，改成 `cancelled` 是讓 Owner 的邀請列表顯示正確。
- Editor 與 Viewer 可以自己退出，只移除自己；邀請維持 `accepted`，同樣不能再用。要回來需要 Owner 重新邀請。
- 行事曆裡的資料都保留，包括被移出者的餐點。畫面只顯示目前成員的座位，被移出者的餐點留在資料庫但不顯示。
- 被移出者的「我參加的行事曆」查詢在伺服器確認後少了這一個。App 停在那本行事曆的唯讀畫面，直到使用者自己往下走（見「被移出之後」）。

### 被移出之後
情境：家人把自己從共用行事曆移出。打開 App 時要知道發生了什麼事，而且還能回頭看之前排過的餐點與清單，但不能再改。

- **偵測**：手機記住每個帳號上次經伺服器確認打開的行事曆（`lastOpen`，連同當時的成員）。伺服器確認的「我參加的行事曆」裡完全沒有它時（已關閉的自己那本仍會列出，不算），`watchMyCalendar` 呼叫一次 `deps.gone`。App 被關掉時被移出也一樣，而且不靠快取：行事曆文件已被逐出快取、只剩餐點與購物行程時，重開後仍能發現。
- **被移出還是自己退出**：伺服器只告訴手機「不在清單上了」。在這支手機上退出（`leaveCalendar`，或 `switchToInvitedCalendar` 退出別人的行事曆）會先記下來，並把 `lastOpen` 清掉，那次消失就不算被移出；退出被拒時把記號拿掉。記號本身只放在記憶體，`lastOpen` 清掉後，重開時也不會被誤判。
  - 已知缺口（接受）：同一個帳號在另一支手機上退出，這支手機會當成被移出。伺服器資料其實分得出來（停止共用會把接受過的邀請改成 `cancelled`，自己退出則維持 `accepted`），但 Owner 離線時可能找不到那份邀請，而且要多查一次伺服器；一個帳號兩支手機的情況少，先不做。
- **停在唯讀畫面**：被移出後，`watchMyCalendar` 回傳 `{ status: 'removed', calendarId, moveOn }`，不論有沒有網路都停在這裡，不自動換到邀請或自己的行事曆，重開 App 也一樣。使用者按下往下走（`moveOn`）後，才像第一次登入一樣先查邀請，再打開或建立自己的行事曆。伺服器又列出這本（被重新邀請並加入）時，照常打開它。
- **只顯示一次說明**：被移出的行事曆記在手機上（`src/data/removedCalendars.ts`，每個 Firebase app 與 uid 一個檔案），帶 `seen` 與 `movedOn`。`useRemovedCalendars` 給出還沒看過的那一筆（`notice`），使用者看過後呼叫 `markSeen`；`moveOn` 也算看過。紀錄本身留著，往下走之後仍能打開唯讀查看；再次被找到時不會重新變成沒看過。伺服器又列出這本時紀錄就刪掉，下次被移出會再說明一次。
- **成員名稱**：被移出的那一刻，行事曆文件通常已經不在快取裡，所以平常監聽清單時就記下成員，上次打開的那本也存在手機上，記錄被移出時一起存，唯讀畫面才能標出每個座位是誰。
- **唯讀查看**：`readRemovedCalendar` 用 `getDocsFromCache` 讀那本的餐點、購物行程與共用外觀，讀一次，因為之後不會再有更新。回傳的 `readOnly: true` 沒有 `CalendarContext`，UI 不提供編輯、勾選或刪除。已刪除的文件與沒有 `text` 的項目照舊略過。
- **不再當成目前的行事曆打開**：已知被移出的行事曆，從快取來的清單裡會被拿掉，往下走之後也不會又照舊打開、改了才被拒（ADR-0003）。
- **快取不見或登出**：系統清掉快取或重裝後，`readRemovedCalendar` 回傳空的內容與 `downloaded: false`，不是錯誤，也不重試；UI 說「這支手機上沒有留下內容」，仍可往下走。登出時清掉 Firestore 快取，被移出的紀錄與 `lastOpen` 也一起清掉。
- 說明與唯讀畫面的樣子和用詞由 UI 決定；資料層只提供「哪一本、何時發現、看過沒有、當時有哪些成員」與往下走的動作。

## Alternatives Considered

### 依成員人數寫死兩人欄位（例如 `meals.mine`、`meals.theirs`）
- **Pros**: 和目前 UI 一對一
- **Cons**: 要支援家庭時得改 schema 與 Security Rules
- **Why not**: 以 `ownerUid` 區分，多人不需要遷移

### `users/{uid}` 記錄目前的行事曆
- **Pros**: 一次讀取就知道要開哪個行事曆
- **Cons**: 被移出時這份文件不會變，App 只能從權限錯誤猜原因；多一份要保持一致的資料
- **Why not**: `memberUids` 查詢在伺服器確認後就能明確知道自己被移出了，之後要支援多個行事曆也直接可用

### 邀請連結或邀請碼
- **Pros**: 不依賴 email 相符，Apple「隱藏我的電子郵件」的使用者也能加入
- **Cons**: 要處理連結分享、過期與 deep link
- **Why not**: UI 設計是用 email 邀請；先接受下面的風險

## Consequences

### Positive
- 「每人每天一餐」與「離線不重複」由文件 ID 保證
- 從兩人換成家庭只需要改 UI
- 每次寫入的 Security Rules 只需要讀一次行事曆文件

### Negative
- 已有行事曆的人接受邀請後，原本那本會關閉（`closedAt`），資料留在 Firestore 但不顯示；退出新的那本後才會重新打開
- 被移出者的餐點留在資料庫但不顯示，佔用少量空間

### Risks
- **Apple 隱藏 email**：用 Apple 登入並隱藏 email 的人，登入的 email 是轉寄地址，和邀請的 email 不同，會無法接受邀請。如果實際使用時遇到，就改用邀請碼。
- **未驗證的 email**：email／密碼登入時，必須先完成 email 驗證才能邀請別人或接受邀請。驗證信可能被當成垃圾郵件，畫面提醒去找（見「email 驗證」）。
- **用錯 email 註冊**：受邀者用另一個 email 註冊，就查不到邀請，會自動建立自己的行事曆。之後對方改邀請新的 email，可以用「關閉自己的行事曆」換過去；畫面提醒用被邀請的 email 註冊，盡量避免發生。
- **超過單一文件上限**：一餐或一個購物行程的所有項目都在同一份文件，Firestore 單一文件最多 1 MiB。若有人貼入極長的內容讓文件超過上限，那筆修改會被拒並消失。正常使用不會發生，接受這個缺口，不為它加限制。

## Verification

驗收條件見 [ADR-0001 Phase 0](0001-phased-mvp-roadmap.md#phase-0--technical-spike) 的 S1、S4，以及 Phase 1、2 的 Security Rules 測試。
