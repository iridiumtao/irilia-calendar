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

本文件只記資料模型、讀取方式與權限。相關決策：[衝突與寫入被拒](0003-conflict-and-rejected-write-policy.md)、[外觀設定](0005-appearance-settings.md)、[邀請與加入](0006-email-invites-and-joining.md)、[換到別人的行事曆](0007-switching-calendars-without-merging.md)、[停止共用與被移出](0008-stop-sharing-and-removed-members.md)、[同步狀態](0009-sync-status-and-downloaded-state.md)。

## Decision

### 集合

```
calendars/{calendarId}                    // 自己建立的那本，calendarId 是自己的 uid
calendars/{calendarId}/meals/{date}_{ownerUid}
calendars/{calendarId}/trips/{autoId}
calendars/{calendarId}/settings/look
invites/{calendarId}_{email}
inviteCodes/{code}                       // 邀請的邀請碼，見 ADR-0010
users/{uid}/settings/personal            // 個人設定，只有本人能讀寫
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
    name: string;                        // 加入時取自 Auth 的顯示名稱；成員可以改自己的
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

// 個人設定，每個使用者一份。沒選過的是 null 或不存在，App 用預設值。
type PersonalSettings = {
  background: HexColor | null;
  members: Record<string, HexColor>;     // 成員的顏色，key 是 uid，自己也在內
  showTypeNames: boolean;                // 沒取名字的計畫顯示類型名稱，預設 false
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

// createdAt 和邀請的相同時才有效
type InviteCode = Pick<Invite, 'calendarId' | 'email' | 'role' | 'invitedByEmail' | 'createdAt'>;
```

- Firestore 存的是 enum 的字串值。Security Rules 只接受列出的值，所以新增 enum 值時，要先部署 Security Rules，再發布會寫入新值的 App。

### 每人每天一餐
餐點的文件 ID 是 `{date}_{ownerUid}`，「每人每天最多一餐」由文件 ID 保證，不靠程式檢查。多人時每位成員各自一份，不需要改模型。

### 不儲存的資料
頭像字母、未同步標示、同步狀態、「下一個空白日」、月曆上與自己相同就隱藏的對方類型，都從既有資料與快照的 metadata 算出。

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
- 成員名稱與 `joinedAt` 在加入時寫入。成員可以改自己的名稱（訪客註冊後補上名字，見 [ADR-0011](0011-guest-accounts.md)），不能改 `joinedAt`；Owner 理論上也不該改，但規則還擋不住（見下一點）。`joinedAt` 決定成員打開哪本行事曆。
- 已知缺口（Phase 4 前接受）：Security Rules 無法取出「被改的是哪個成員」，所以 Owner 改角色時，只檢查只改了一位既有成員、不是 Owner 自己，不檢查寫進去的內容。Owner 因此也能寫入無效的角色、改那位成員的名字或 `joinedAt`（影響他有兩本行事曆時打開哪本），甚至把那一項換成不是 map 的值。只有行事曆的 Owner 做得到，所以先接受；要補上可以設成員人數上限，逐一檢查每位成員。客戶端讀成員資料時要能容忍格式不對的項目。

### 替其他成員安排餐點
情境：一個人知道對方今天要外食，或決定今晚煮給對方吃，直接排在對方的座位上。

- Owner 與 Editor 用 `planMeal` 帶對方的 `ownerUid`。餐點永遠是 `ownerUid` 那個人的，誰排的都一樣；之後改、勾選、刪除和自己的餐點相同。
- 不另存「是誰排的」。`updatedBy` 記最後修改的人，兩人時不是自己就是對方；需要更清楚時再加欄位。
- 可以替 Viewer 排餐（例如替不會用 App 的家人排），Viewer 看得到但不能改。
- 餐點不能轉給別人：`ownerUid` 和文件 ID 綁在一起，`editMeal` 也不送 `ownerUid`。要換人就在對方的座位重新排，再刪掉原本的。
- 畫面只給現任成員座位：`mealsByDay(meals, memberUids)` 依 `memberUids` 篩掉被移出成員的餐點。Security Rules 也不讓人替被移出的成員新排餐點，或把他已刪除的餐點排回來。
- 已知缺口（接受）：`planMeal` 寫入整份文件，在對方已經有餐點的那天再排一次，會整份取代，包括清單項目。畫面只在空座位提供「安排餐點」，已有餐點時改用編輯，所以只在對方的餐點還沒同步到這支手機時（例如任一邊離線）才會發生，依 ADR-0003 後到的贏。

## Alternatives Considered

### 依成員人數寫死兩人欄位（例如 `meals.mine`、`meals.theirs`）
- **Pros**: 和目前 UI 一對一
- **Cons**: 要支援家庭時得改 schema 與 Security Rules
- **Why not**: 以 `ownerUid` 區分，多人不需要遷移

### `users/{uid}` 記錄目前的行事曆
- **Pros**: 一次讀取就知道要開哪個行事曆
- **Cons**: 被移出時這份文件不會變，App 只能從權限錯誤猜原因；多一份要保持一致的資料
- **Why not**: `memberUids` 查詢在伺服器確認後就能明確知道自己被移出了，之後要支援多個行事曆也直接可用

## Consequences

### Positive
- 「每人每天一餐」與「離線不重複」由文件 ID 保證
- 從兩人換成家庭只需要改 UI
- 每次寫入的 Security Rules 只需要讀一次行事曆文件

### Negative
- 已刪除的文件與被移出者的餐點仍留在資料庫，客戶端要略過

### Risks
- **超過單一文件上限**：一餐或一個購物行程的所有項目都在同一份文件，Firestore 單一文件最多 1 MiB。若有人貼入極長的內容讓文件超過上限，那筆修改會被拒並消失。正常使用不會發生，接受這個缺口，不為它加限制。

## Verification

驗收條件見 [路線圖 Phase 0](../roadmap.md#phase-0--technical-spike) 的 S1、S4，以及 Phase 1、2 的 Security Rules 測試。
