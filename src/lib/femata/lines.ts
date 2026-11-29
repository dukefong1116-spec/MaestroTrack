/**
 * Everything Femata can say, by topic. The one place to add, change or
 * remove a line: src/lib/femata/talk.ts picks the topic and a line from
 * it, never the same one twice in a row.
 *
 * Blanks in {braces} are filled in from what the app knows; a line whose
 * blank has nothing to fill it is skipped, so a line may freely use any
 * of them:
 *   {name} first name · {instrument} "cello" · {streak} days in a row ·
 *   {next} the streak tomorrow · {minutes} minutes (this session or
 *   today) · {goal} today's goal · {left} minutes still to go today ·
 *   {best} longest streak · {milestone} next streak milestone ·
 *   {toMilestone} days to it · {teacher} teacher's first name ·
 *   {title} the assignment / piece / message / news · {time} a lesson's
 *   time · {student} a student's name · {count} a number of things
 *
 * Keep them short (they sit in a small bubble), warm, and true: nothing
 * here may claim something the app does not know.
 */
export const LINES = {
  /* ── studio news (announced once, when Today opens) ─────────────── */
  assignment: [
    'Psst, {teacher} sent you a new assignment: {title}.',
    'New assignment from {teacher}! "{title}". Want to look?',
    'Ooh, homework from {teacher}: {title}.',
    '{teacher} left you something to work on: {title}.',
    'Fresh assignment just landed: {title}.',
    'Heads up, {name}: a new assignment, "{title}".',
  ],
  message: [
    '{teacher} sent you a message!',
    'You have a new message from {teacher}. Want to read it?',
    'Ding! A message from {teacher} is waiting.',
    "{teacher} wrote to you. I didn't peek, promise.",
    'New message from your teacher, {name}.',
  ],
  piece: [
    '{teacher} added a new piece to your library: {title}.',
    'New music! {teacher} gave you {title}.',
    'Something new to learn: {title}, from {teacher}.',
    "There's a new piece in your library: {title}.",
  ],
  lessonSoon: [
    'Lesson at {time}! Time for a quick warm-up?',
    'Your lesson starts at {time}. You ready?',
    'Lesson soon, at {time}. Tune up and you’re set!',
    "It's almost lesson time ({time}). Go get 'em, {name}!",
  ],
  lessonTomorrow: [
    'Lesson tomorrow at {time}! Ten minutes on the tricky bits tonight?',
    'You have a lesson tomorrow at {time}. A little practice now goes a long way.',
    "Tomorrow's lesson is at {time}. Let's show {teacher} something new!",
    'Lesson tomorrow, {time}. Future you will thank you for practising today.',
  ],
  leaguePassed: [
    '{title}! Time to take your spot back?',
    'Uh-oh, {title}. One session and you can catch up.',
    '{title}. Shall we show them?',
  ],
  leagueResults: [
    'Your league results are in! Go see how you did.',
    "Last week's league is done. Want to see where you landed?",
    'League results! I have a good feeling about this.',
  ],
  leagueLastDay: [
    "{title}. Let's make it count!",
    "It's the last day of the league week. {title}.",
  ],

  /* ── your streak and today ──────────────────────────────────────── */
  frozen: [
    'Brr! A freeze saved your {streak}-day streak. Practise today to thaw it.',
    "Your flame is frozen, but it's safe. Play a little to warm it up!",
    'Ice, ice, baby. A freeze is holding your streak. Thaw it today?',
    'Your streak is chilling (literally). Practise to melt the ice.',
    "Phew, a freeze caught your streak. Let's not need another one!",
  ],
  atRisk: [
    "It's getting late and the flame's still out. {left} minutes keeps your {streak} days alive!",
    "Don't let {streak} days slip away! Just {left} minutes tonight.",
    'Quick one before bed? {left} minutes saves your streak.',
    "I'm a little worried about our {streak}-day streak. {left} minutes?",
    'Tonight counts too! {left} minutes and your flame stays lit.',
  ],
  notYet: [
    "Ready when you are! {left} minutes lights today's flame.",
    "Today's flame is waiting. {left} minutes and it's lit!",
    'Fancy a practice, {name}? Day {next} is right there.',
    "Let's make it day {next}! Just {left} minutes.",
    'Your {instrument} misses you. Play something?',
    '{left} minutes. That’s less than an episode of anything.',
  ],
  startStreak: [
    "Let's start a streak today, {name}! Day 1 is the best day.",
    'Every streak starts with one day. How about today?',
    'A new streak is one practice away!',
    "Pick up your {instrument} and let's light the first flame.",
  ],
  litToday: [
    "Today's lit! {minutes} minutes so far.",
    'Flame on! Day {streak} is done.',
    'Nice, {name}. Your {streak}-day streak is safe today.',
    "You practised today. I'm doing a happy dance.",
    '{minutes} minutes today. Want to reach {goal}?',
  ],
  goalDone: [
    'Goal done! {minutes} minutes today. You’re amazing.',
    "You hit today's goal. Rest those fingers!",
    "{minutes} minutes! That's a whole goal and then some.",
    'Goal smashed, {name}. See you tomorrow?',
    'You practised a lot today. Proud of you!',
  ],
  milestoneNear: [
    '{toMilestone} more days to a {milestone}-day streak!',
    'Only {toMilestone} days until {milestone}. We’re so close!',
    'A {milestone}-day streak is just {toMilestone} days away.',
  ],
  bestStreak: [
    'Your best streak ever is {best} days. Can we beat it?',
    "{best} days is your record. Let's go for {next}!",
  ],

  /* ── right after a session is saved ─────────────────────────────── */
  afterFirst: [
    'Your very first session! This is the start of something great.',
    'Session number one! I knew you had it in you.',
    "First practice logged. Welcome to the club, {name}!",
  ],
  afterMilestone: [
    '{streak} days in a row! That’s a milestone, {name}!',
    'WOW. A {streak}-day streak. Take a bow!',
    '{streak} days! Frame this moment.',
  ],
  afterThawed: [
    'You thawed the ice! Your {streak}-day streak is back on.',
    'Melted! The flame is lit again.',
  ],
  afterLongest: [
    'Day {streak}: a new record! Your longest streak ever.',
    "{streak} days is your best ever. You're on fire!",
  ],
  afterGoal: [
    'Good job! {minutes} minutes and today’s goal is done.',
    'Goal done! Day {streak} in a row.',
    'That’s the goal! {minutes} minutes today.',
  ],
  afterStreak: [
    "Good job! It's your {streak}-day streak.",
    'Day {streak} in a row. Keep it going!',
    '{minutes} minutes, done. That’s {streak} days straight!',
    'Another one for the streak: {streak} days!',
    'You showed up again. {streak} days!',
  ],
  afterLong: [
    '{minutes} minutes! That was a big one.',
    'Wow, {minutes} minutes. Your {instrument} is impressed.',
    "You practised a lot today. Don't forget to stretch!",
  ],
  afterShort: [
    'Short and sweet! Every minute counts.',
    '{minutes} minutes in the bag. Nice!',
    'A little practice beats none. Good job!',
  ],

  /* ── during a practice session ──────────────────────────────────── */
  sessionRunning: [
    "You've got this!",
    'Nice focus.',
    'Slow practice is fast progress.',
    'Breathe, relax your shoulders.',
    'Try that bit once more, slower.',
    'Sounding good from here!',
    '{minutes} minutes in. Keep going!',
  ],
  sessionHalfway: [
    "Halfway to today's goal!",
    '{left} more minutes to the goal.',
  ],
  sessionGoal: [
    "That's today's goal! Anything extra is a bonus.",
    'Goal reached. Want to keep going?',
  ],
  sessionPaused: [
    'Taking a break? Good idea. Drink some water.',
    "I'll wait right here.",
    'Paused. Stretch those hands!',
  ],

  /* ── hello, by time of day ──────────────────────────────────────── */
  morning: [
    'Good morning, {name}!',
    'Morning! A little practice before the day gets busy?',
    'Rise and shine (and play)!',
  ],
  afternoon: [
    'Hey {name}! How was your day?',
    'Good afternoon! Got a few minutes for your {instrument}?',
    'Hi! Perfect time for a practice, if you ask me.',
  ],
  evening: [
    'Good evening, {name}!',
    'Evening practice is the coziest practice.',
    'Hey! Winding down? A few minutes of music helps.',
  ],
  lateNight: [
    "It's late, {name}! Don't forget to sleep.",
    'Night owl mode, huh?',
    'Sleep helps your brain remember what you practised.',
  ],

  /* ── when nothing else is going on ──────────────────────────────── */
  tips: [
    'Tip: practise the hardest bar first, while your brain is fresh.',
    'Tip: slow it down until it’s easy, then speed up a little.',
    'Tip: record yourself. Your ears notice things your hands don’t.',
    'Tip: short and often beats long and rarely.',
    'Tip: warm up with something you already love.',
    'Tip: use the metronome for the tricky passages.',
    'Tip: end on something you play well. Finish happy!',
    'Tip: tune first. Everything sounds better in tune.',
    'Tip: if you keep missing a note, practise the jump to it, not the whole line.',
    'Tip: take a break every 25 minutes or so.',
  ],
  facts: [
    'Fun fact: Mozart wrote his first piece at about age five.',
    "Fun fact: a piano has 88 keys, but most pieces don't use them all.",
    'Fun fact: the oldest known instruments are flutes made of bone, over 40,000 years old.',
    'Fun fact: Beethoven kept composing after he lost his hearing.',
    'Fun fact: a violin is made of over 70 pieces of wood.',
    'Fun fact: the word "piano" is short for "pianoforte", soft-loud.',
    'Fun fact: orchestras tune to the oboe’s A.',
    'Fun fact: practising music can make your memory stronger.',
  ],
  jokes: [
    'Why did the music note go to school? To get a little sharper.',
    "I'm an F. Some people say I'm the forte of the alphabet.",
    'What do you call a cow that plays an instrument? A moo-sician.',
    "Why was the piano locked out? It couldn't find the right keys.",
    'I tried to tell a joke about a chord. It was pretty minor.',
    'Why did the music stand need glasses? Too many notes.',
  ],
  pat: [
    'Hehe, that tickles!',
    'Hi hi hi!',
    "I'm Femata, your practice buddy!",
    'Boop!',
    'You found me!',
    "Careful, I'm sensitive. (I'm a note, after all.)",
  ],

  /* ── teachers ───────────────────────────────────────────────────── */
  tSubmission: [
    '{title}. Want to listen?',
    'New work to review: {title}.',
    '{title}! Fresh from the practice room.',
  ],
  tJoin: [
    '{title}! Let them in?',
    'Someone wants to join your studio. Accept or decline on your students page.',
  ],
  tMessage: [
    '{title}.',
    'You have a new message from a student.',
  ],
  tNoteDue: [
    "Don't forget your lesson notes for {student}.",
    'Lesson notes for {student} are waiting.',
  ],
  tLessonSoon: [
    'Lesson soon at {time}!',
    'Your next lesson is at {time}.',
  ],
  tGreeting: [
    'Hi {name}! Ready to teach?',
    'Your studio is looking good today.',
    'Hello, maestro {name}!',
    "Teaching is practising twice, they say. You're doing great.",
  ],
} satisfies Record<string, string[]>

export type Topic = keyof typeof LINES
