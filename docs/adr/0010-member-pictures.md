# ADR-0010: 成員頭像存在行事曆的成員資料裡

**Date**: 2026-12-30
**Status**: proposed
**Deciders**: lhsueh1（待 歐東 Iridium 確認資料層與 Security Rules）

## Context

使用者想在設定裡為自己選一個簡單的頭像，取代名字的第一個字。頭像顯示在計畫、購物行程和成員頁上自己的位置，共用的人也要看得到。目前提供四種：名字的第一個字（預設）、科摩多龍、科摩多龍玩偶、Iri。

[ADR-0005](0005-appearance-settings.md) 的個人設定（`users/{uid}/settings/personal`）只有本人讀得到，所以頭像不能放在那裡。

## Decision

頭像存在行事曆文件裡自己的成員資料：`calendars/{cid}.members[uid].picture`，和名字放在一起。

- 值是 `MemberPicture`（`letter`、`komodo`、`plush komodo`、`iri`）。沒有這個欄位或讀到不認得的值時，顯示名字的第一個字。
- 任何成員（包括 Viewer）都能改自己的頭像，因為這是自己的資料，不是行事曆的內容。Security Rules 的 `changingMyPicture` 只允許改自己那一筆的 `picture`，而且值必須是 `MemberPicture`；同一次寫入不能順便改角色、名字或 `joinedAt`。
- 寫入用 `updateDoc` 只寫 `members.{uid}.picture` 一個欄位，離線時照樣能改；兩支手機同時改，後到的贏（ADR-0003）。
- 頭像底色：名字的第一個字放在自己的顏色上；圖片放在自己顏色的淡色（三成顏色、七成白）上，因為灰色的科摩多龍在預設的深綠色上看不清楚。
- 「恢復原本樣子」只還原顏色與圖示，不改頭像：頭像是你是誰，不是外觀；Undo 也只記得顏色。
- 圖片是 App 內建的 PNG（`assets/pictures/`），不上傳，所以不需要 Storage，也不會有別人看不到圖片的情況。
- 新增圖片時，`MemberPicture`、`firestore.rules` 和 `assets/pictures/` 要一起改，並且先部署 Rules 再發布會寫入新值的 App。

## Alternatives Considered

### 存在 `users/{uid}` 底下，讓同一行事曆的成員讀取
- **Pros**: 換行事曆時頭像跟著帳號走
- **Cons**: Rules 要查對方是否和自己在同一本行事曆，每次讀取都多一次 `get()`；還要多一個監聽
- **Why not**: 兩人共用一本行事曆的情況下，換行事曆很少發生，重選一次即可

### 讓使用者上傳自己的照片
- **Pros**: 更有個人特色
- **Cons**: 需要 Firebase Storage、裁切 UI、Storage Rules 和離線處理
- **Why not**: 超出這次的範圍

## Consequences

### Positive
- 共用的人看到同樣的頭像，不需要新的文件或監聽
- 離線也能改，連線後同步

### Negative
- 頭像跟著行事曆：加入別人的行事曆（ADR-0007）後，要在新的行事曆再選一次

### Risks
- 舊版 App 讀到新的 `picture` 值時不會壞：`readCalendar` 遇到不認得的值顯示名字的第一個字
