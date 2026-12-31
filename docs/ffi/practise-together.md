# Practise together now

A plan, not built. Chosen 2026-12-28 from the ideas for the chat's + menu. In [FFI](../FFI.md).

**In one line:** you invite a friend from your chat, they tap Join, both phones count down 3-2-1, and both practice timers start at the same moment.

## What it's like

1. **Invite.** Ana opens her chat with Ben, taps **+**, then **Practise together**. She picks 15, 25 or 45 minutes, or "No goal", and taps **Invite Ben**.
2. **Wait.** Ana's chat shows a card: both pictures, "Waiting for Ben", and a ring that empties over 10 minutes. She can cancel, keep chatting, or leave the page.
3. **Join.** Ben gets a notification, "Ana wants to practise with you now". It's also on his bell, and the card in his chat has **Join** and **Not now**.
4. **Countdown.** When Ben taps Join, both phones show the same full screen: two pictures slide together, 3, 2, 1, "Go!".
5. **Practise.** Each has their own normal practice screen and timer. A small row at the top shows the friend's picture and one status: *Practising*, *Paused* or *Finished, 25 min*.
6. **Finish.** Each saves on their own, as today. When both have done 10 minutes or more, both see "You practised together", with the two times side by side and Femata celebrating.

## Rules

| | |
|---|---|
| An invite lasts | 10 minutes, then the card says "Ben didn't make it this time" |
| At once | One open invite per person. A new one replaces the old one |
| Limits | 3 a day to one friend, 6 a day to everyone, checked by the server like nudges |
| Quiet hours | No invites in the friend's quiet hours. Ana sees "It's Ben's quiet time until 8 AM" |
| Switched off | "Let friends nudge me" also covers these invites, so there's no new setting |
| Both invite each other | The second invite counts as Join |
| Not now | The card says "Ben can't right now". No push is sent about it |
| Pausing or stopping | Only affects your own timer, never your friend's |
| What counts | Each person's own minutes, checked by the server as today. Streak, league and duet work as they do now, with no extra XP |
| Under 13 | Not available, because under-13s have no friends |
| More than two people | Not in the first version |

## Tricky cases

- **Ana has closed the app when Ben joins.** Ben's timer starts. Ana gets "Ben's in. Come and join", and her timer starts when she opens it. A timer never starts while its owner isn't there.
- **Someone already has a timer running.** It isn't reset. They skip the countdown and the friend row appears in their session.
- **A phone's clock is wrong.** The server picks the start moment. Each phone works out how far its clock is from the server's, so both hit "Go!" within about half a second.
- **The connection drops.** The timer runs on the phone and carries on. The friend row shows the last status it had.
- **An app is closed mid-session.** After 3 hours with no news, the friend row disappears.
- **They stop being friends or one blocks the other.** The friendship record is deleted, so the invite goes with it. Both timers carry on as normal sessions.
- **They're in different time zones.** Nothing special: each one's minutes count for their own day.

## How to build it

### Data

One new field on `friendships/{pair}`. Only the server writes it, and both apps already listen to it live:

```
together: {
  id, by, at, goal,            // who asked, when, minutes (0 = none)
  state: 'asked' | 'on' | 'no' | 'over',
  startAt,                     // server time, about 5 seconds after Join
  people: { [uid]: { s: 'on' | 'paused' | 'done', at, minutes? } },
}
```

Friends can already read this record and can't write to it, so **no security rules change**.

### Server

- `api/friends.js` gets four actions (still one Vercel function, because the plan allows only 12):
  - `together { friend, goal }`: checks the limits, quiet hours and nudge switch, writes `asked`, sends the push
  - `join { friend }`: checks the invite is open and under 10 minutes old, sets `on` and `startAt`, returns the server's time
  - `decline { friend }`: Not now, or Ana cancelling
  - `status { friend, id, s, minutes }`: started, paused, finished
- `join` runs in a transaction, so two taps can't start it twice.
- `status` is sent only when something changes, never every second, to keep the cost close to nothing. The minutes in the final screen come from `verifiedPractice`, not from what the phone says.
- `src/lib/notify/copy.js` gets three messages: `together-invite`, `together-joined`, `together-done`. The invite is exempt from the 3-a-day push limit, because a late one is useless.

### App

| File | Change |
|---|---|
| `components/friends/ChatBox.tsx` | A "Practise together" tile in the + menu |
| `components/friends/TogetherSheet.tsx` (new) | Pick the minutes, Invite |
| `components/friends/TogetherCard.tsx` (new) | The live card in the chat: waiting, Join, Not now, over |
| `components/friends/TogetherStart.tsx` (new) | The countdown, shown over any page. Sits beside `DuetMoment` in `App.tsx` |
| `lib/friends/together.ts` (new) | Clock difference, whose turn it is, when an invite is over. No screens, so easy to test |
| `pages/student/SessionPage.tsx` | `?together=<friend>` skips the prep page, starts the timer and sets the goal; reports paused and finished |
| `components/session/TogetherRow.tsx` (new) | The friend's picture and status |
| `components/friends/FriendsMoment.tsx` | "You practised together" after saving |
| `lib/utils/notifications.ts` | The invite on the bell, gone once it's over |

The card is drawn from the friendship record, not saved as a chat message, so there is one source of truth and no old "Join" buttons further up the chat.

Sound: iPhones only allow sound after a tap, so Invite and Join both have to unlock it (`primeAudioContext`) for the metronome and tuner to work.

### Order

1. Server actions and limits, with tests
2. Invite sheet, chat card and bell
3. Countdown and the timer starting on both phones
4. Friend row in the session, and "You practised together"
5. Notifications
6. Two signed-in browsers side by side, then two real phones

### Tests

- Limits, quiet hours, nudges off, expired invite, joining twice, both inviting at once, a stranger joining, blocked in the middle
- Clock difference: a phone 10 minutes fast and one 10 minutes slow still start together
- A running timer is never reset; discarding a session tells the friend "finished"
- A normal session with no friend behaves exactly as it does today

## Before starting

- **iPhone notifications.** This idea depends on the invite arriving straight away. iPhone push needs the paid Apple Developer Program. Without it, Ben only sees the invite if Femata is already open. Build this after that's in place.
- **To decide:**
  - Which minutes to offer (suggested: 15, 25, 45, no goal)
  - Whether to add a button on the duet page too (suggested: yes, once the chat one works)
  - Whether it becomes a friend quest, "Practise together twice this week" (suggested: later; friend quests are parked in FFI since 2026-12-30)
