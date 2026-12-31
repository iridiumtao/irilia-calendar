# ADR-0014: 每個人有自己的清單背景，餐點用擁有者的顏色

**Date**: 2026-12-30
**Status**: accepted
**Deciders**: lhsueh1

## Context

[ADR-0005](0005-appearance-settings.md) 讓四個清單底色由整個行事曆共用，一個人改了，另一個人的設定頁和行事曆也跟著變。但清單背景是各自替自己的餐點挑的顏色，和背景色一樣屬於個人喜好；一個人調整自己的配色，不該改掉對方設定頁裡的選擇。

同時，對方打開你的餐點時，應該看到你替它選的顏色，不是同一個代號在他自己配色裡的顏色。只有餐點的擁有者能替餐點選顏色，所以「擁有者的配色」就是「選顏色那個人的配色」。

## Decision

- 每個成員的四個清單背景存在行事曆文件自己的成員資料裡：`members[uid].listColors`，鍵是 `color2` 到 `color5`，值是 `#RRGGBB`。和頭像（[ADR-0012](0012-member-pictures.md)）放在同一處，因為其他成員要讀得到；`users/{uid}/settings/personal` 只有本人能讀。
- 餐點的顏色在所有地方（月曆、單日彈窗、清單頁）都用餐點擁有者的配色顯示。`color1` 仍是白色。
- 沒選過的顏色用 `settings/look` 裡共用的 `listColors`，所以上線時誰的畫面都不會變。共用的值不再從設定頁修改。
- Security Rules（`changingMyListColors`）：任何角色的成員，只能改自己那筆的 `listColors`，只能有四個鍵，每個值都是 `#RRGGBB`；也可以整個刪掉。
- 「恢復原本樣子」也清掉自己的清單背景，回到共用的顏色；復原時寫回原本的值。
- 設定頁的說明改成：類型圖示兩人共用；清單背景對方只會在你的餐點上看到；主要顏色只有你看得到。

## Alternatives Considered

### 存在個人設定（`users/{uid}/settings/personal`）
- **Pros**: 和背景色放在一起
- **Cons**: 只有本人能讀，對方打開你的餐點時拿不到你的顏色
- **Why not**: 做不到「對方看到你選的顏色」

### 餐點直接存顏色值，不存代號
- **Pros**: 不必讀擁有者的配色
- **Cons**: 要改餐點的資料格式和 Rules；改配色後，舊餐點不會跟著變
- **Why not**: 改動大，而且改配色時，使用者會預期自己的餐點一起變

## Consequences

### Positive
- 各自的設定頁只顯示自己的配色；對方看到的是你替餐點選的顏色

### Negative
- 你改了配色，對方畫面上你的餐點也會跟著變色（他自己的設定不受影響）

### Risks
- 行事曆文件多了一個欄位：成員數很少，文件大小不是問題。

## Verification

`test/memberChanges.test.ts`（Emulator）涵蓋：自己改顏色、清除與復原、不能改別人的、只接受四個鍵和 `#RRGGBB`、不能夾帶其他修改。`src/ui/people.test.ts` 涵蓋每個人的餐點用自己的顏色，沒選的用共用的。
