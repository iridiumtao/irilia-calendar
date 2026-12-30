# TEMPORARY PLACEHOLDER UI: replace this whole folder

Everything in `src/sharing/` is a throwaway test UI for the email invite flow (ADR-0004, ADR-0001
Phase 2 "用 email 邀請與接受邀請"). It is not the product design. It exists only so the flow can be
tried on a device or against the emulators before the real screens are built.

UI teammate (or your agent): delete this folder and build the real screens in `src/ui/`, following
the design and `src/ui/i18n.ts`. Then remove the lines in `App.tsx` marked `TEMPORARY (src/sharing)`.

Keep the behavior these screens call, which lives outside the UI:

- `src/data/invites.ts`: `inviteByEmail`, `cancelInvite`, `listenCalendarInvites`, `listenMyInvites`, `acceptInvite`
- `src/calendar/myCalendar.ts`: the `invited` state of `useMyCalendar` and `EmailNotVerifiedError`
- `src/auth/firebaseAuthService.ts`: `refreshEmailVerified` (call it before inviting or accepting)

| Placeholder | Real UI needed | Wired to |
| --- | --- | --- |
| `InvitedScreen.tsx` | First sign-in when someone has already invited you: accept, or start your own calendar | `useMyCalendar` state `invited` (`invites`, `accept`, `startOwnCalendar`) |
| `InviteCard.tsx` | One invite: who it is from, the role, accept with a spinner, the "verify your email first" prompt, and an error if the invite was cancelled | `accept(invite)` |
| `NewInviteNotice.tsx` | People who already have a calendar get a new invite | `useMyPendingInvites` + `acceptInviteNow` in `connected.ts` |
| `ShareCalendarScreen.tsx` | The owner invites by email (editor or viewer), sees the invites, cancels one | `useCalendarInvites`, `inviteNow`, `cancelInvite` in `connected.ts` |

Known gaps left for the real UI: no "resend verification email" (there is no such function yet),
the share button is shown to every member although only the owner may invite (others get an error),
UI text is Traditional Chinese only, and accepting while already in a calendar switches to the
joined calendar without saying so first.
