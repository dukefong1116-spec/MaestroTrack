# Friend quests (removed 2026-12-30, parked in the FFI list)

Weekly quests two friends did together (one easy, one medium and one hard to
pick from each week, 7 days to finish), with freezes and a badge as rewards.
Duet streaks, nudges and chats stayed in the app.

`friend-quests.patch` is the whole removal as one diff. It holds the deleted
files in full (quests.js, quests.d.ts, their tests, QuestCard, QuestIcon) and
every quest part taken out of other files:

- server: `api/_lib/friends.js` (questOptions, startQuest, markQuest,
  rewards, and the quest recount in syncDuets) and `api/friends.js` (the
  `quests`, `quest` and `questMark` actions)
- app: the quest card on a duet page, the quest bar on the Friends list and
  in the after-session friends moment, the "Quest complete" screen, the
  `friend-quest` push, the quest types and API calls
- tests: the quest server tests

To bring it back, from the repo root:

```bash
git apply -R docs/ffi/removed/friend-quests/friend-quests.patch
```

Expect conflicts in any of these files that have changed since then.

Production data was not touched. Friendships that had a quest still store
their `quest` and `questLog` fields; nothing reads them now.
