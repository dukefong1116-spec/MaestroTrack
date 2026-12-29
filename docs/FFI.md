# Future feature ideas (FFI)

Ideas we're keeping for later. Anyone can add one, you or any Claude session.

- **Ideas** are not built yet. Tick one off when it's built and move it to **Built**, with the date and commit.
- **Removed** keeps features we took out, with their code in [`ffi/removed/`](ffi/removed/), so they can come back.

---

## Ideas

- [ ] **Birthday celebration.** On someone's birthday, Today opens with a special moment: Femata in a party hat, birthday confetti, "Happy birthday, Ava! 🎂", and maybe a free streak freeze as a present. A small cake appears on their profile that day.
  - Data: `birthMonthDay` ('MM-dd') is saved at sign-up for everyone 13 and over (added 2026-12-28). Under-13s already have `turns13` and `useThirteen`.
  - Open: accounts made before 2026-12-28 have no birthday. We could let them add it in Settings → Profile.
- [ ] **Tap-to-commit.** This replaces "hold to commit" at the end of setup. You tap faster and faster, Femata swells, and on the last tap it bursts into the welcome screen. Plan from 2026-12-28:
  - Each tap swells Femata (spring, not linear). Taps that come quickly add more than slow ones, and stopping lets it shrink back slowly.
  - With each tap the colour goes from blue to warm. The ring of dots fills up and the shaking gets stronger.
  - At 100% it holds for a beat (squash), then bursts: a flash, a ring, confetti, and the welcome screen.
  - Haptics: install `@capacitor/haptics`. Taps go from light to medium to heavy as it fills, it buzzes rapidly just before the burst, and a success notification plays on the burst. Today `navigator.vibrate` does nothing on iPhone, so the app has no haptics there.
  - Fallbacks: Space or Enter can be tapped like the button. With reduced motion, fewer taps are needed and there's no shaking.
- [ ] **Animation upgrades.** These moments are still too simple (found 2026-12-28):
  - Duet moment: has no staged motion.
  - Submit moment: only fades in.
  - Freeze / thaw: the ice is nice, but the number and text after it only fade in.
  - Daily goal: after the burst, the heading only fades in.
- [ ] **Score inside Femata on iPad.** Option A, the demo shown in the iPad simulator in Dec 2026: the music sits in the practice screen, with the timer and tools floating over it.
- [ ] **New instrument icons ("style D")**, 32 of them, shown bigger in the picker. They're drawn but not in the app yet. See https://claude.ai/artifact/MpqHLVoR5mQQS1AKQUGCZr
- [ ] **Server push notifications on iPhone.** These wait on the paid Apple Developer Program, because free signing can't send push.

## Built

_(Move ideas here when they ship: `- [x] Idea, built YYYY-MM-DD, commit abc1234`.)_

## Removed

- **"Before you join" age check** (`src/pages/auth/AgeEligibilityGate.tsx`). The "I am 13 or older / I am under 13" screen before sign-up. Replaced by the birthday picker (`BirthdayGate`, commit 0871aac) and removed from the live app on 2026-12-28. Code: [`ffi/removed/AgeEligibilityGate.tsx`](ffi/removed/AgeEligibilityGate.tsx)
- **Old sign-up page** (`src/pages/auth/SignupPage.tsx`). The single-form sign-up from before the step-by-step setup, removed in 0871aac. Code: [`ffi/removed/SignupPage.tsx`](ffi/removed/SignupPage.tsx)
