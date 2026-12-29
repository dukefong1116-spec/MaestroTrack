import type { ExperienceLevel, InstrumentType } from '@/types'
import type { InstrumentArtId } from './instrumentArt'

/**
 * What the first-run setup offers. The instruments the app has a type for
 * keep it; the others are saved as 'other' with their own name
 * (UserProfile.instrumentName). Each has its own picture (instrumentArt.ts).
 */
export interface CatalogInstrument {
  id: InstrumentArtId
  label: string
  type?: InstrumentType
  /** Other words it is looked up by in the search. */
  also?: string
}

export const INSTRUMENT_GROUPS: { title: string; items: CatalogInstrument[] }[] = [
  { title: 'Keys', items: [
    { id: 'piano', label: 'Piano', type: 'piano' },
    { id: 'organ', label: 'Organ' },
    { id: 'keyboard', label: 'Keyboard', also: 'electric piano digital' },
    { id: 'synthesizer', label: 'Synthesizer', also: 'synth' },
    { id: 'accordion', label: 'Accordion' },
    { id: 'melodica', label: 'Melodica' },
  ] },
  { title: 'Strings', items: [
    { id: 'violin', label: 'Violin', type: 'violin', also: 'fiddle' },
    { id: 'viola', label: 'Viola', type: 'viola' },
    { id: 'cello', label: 'Cello', type: 'cello' },
    { id: 'double-bass', label: 'Double Bass', also: 'upright bass contrabass' },
    { id: 'harp', label: 'Harp' },
  ] },
  { title: 'Guitar & folk', items: [
    { id: 'guitar', label: 'Guitar', type: 'guitar', also: 'acoustic classical' },
    { id: 'electric-guitar', label: 'Electric Guitar' },
    { id: 'bass-guitar', label: 'Bass Guitar', also: 'electric bass' },
    { id: 'ukulele', label: 'Ukulele', also: 'uke' },
    { id: 'banjo', label: 'Banjo' },
    { id: 'mandolin', label: 'Mandolin' },
    { id: 'harmonica', label: 'Harmonica', also: 'mouth organ' },
    { id: 'bagpipes', label: 'Bagpipes' },
    { id: 'kalimba', label: 'Kalimba', also: 'thumb piano mbira' },
  ] },
  { title: 'World strings', items: [
    { id: 'erhu', label: 'Erhu', also: '二胡 chinese violin' },
    { id: 'pipa', label: 'Pipa', also: '琵琶' },
    { id: 'guzheng', label: 'Guzheng', also: '古筝 zither koto' },
    { id: 'shamisen', label: 'Shamisen', also: '三味線' },
    { id: 'sitar', label: 'Sitar' },
    { id: 'oud', label: 'Oud' },
    { id: 'balalaika', label: 'Balalaika' },
  ] },
  { title: 'Woodwinds', items: [
    { id: 'flute', label: 'Flute', type: 'flute' },
    { id: 'piccolo', label: 'Piccolo' },
    { id: 'recorder', label: 'Recorder' },
    { id: 'clarinet', label: 'Clarinet', type: 'clarinet' },
    { id: 'bass-clarinet', label: 'Bass Clarinet' },
    { id: 'oboe', label: 'Oboe' },
    { id: 'bassoon', label: 'Bassoon' },
    { id: 'saxophone', label: 'Saxophone', type: 'saxophone', also: 'sax alto tenor' },
    { id: 'pan-flute', label: 'Pan Flute', also: 'panpipes' },
    { id: 'ocarina', label: 'Ocarina' },
  ] },
  { title: 'Brass', items: [
    { id: 'trumpet', label: 'Trumpet', type: 'trumpet', also: 'cornet' },
    { id: 'french-horn', label: 'French Horn' },
    { id: 'trombone', label: 'Trombone', type: 'trombone' },
    { id: 'euphonium', label: 'Euphonium', also: 'baritone' },
    { id: 'tuba', label: 'Tuba' },
    { id: 'sousaphone', label: 'Sousaphone' },
  ] },
  { title: 'Percussion', items: [
    { id: 'drum-kit', label: 'Drum Kit', also: 'drums drum set' },
    { id: 'percussion', label: 'Percussion', type: 'percussion', also: 'snare' },
    { id: 'timpani', label: 'Timpani', also: 'kettledrums' },
    { id: 'marimba', label: 'Marimba', also: 'vibraphone' },
    { id: 'xylophone', label: 'Xylophone', also: 'glockenspiel' },
    { id: 'cymbals', label: 'Cymbals' },
    { id: 'tambourine', label: 'Tambourine' },
    { id: 'triangle', label: 'Triangle' },
    { id: 'bongos', label: 'Bongos', also: 'congas hand drums' },
    { id: 'djembe', label: 'Djembe', also: 'hand drums' },
    { id: 'cajon', label: 'Cajon', also: 'cajón box drum' },
    { id: 'maracas', label: 'Maracas', also: 'shakers' },
    { id: 'gong', label: 'Gong' },
    { id: 'handbell', label: 'Handbell', also: 'bells' },
  ] },
  { title: 'Electronic', items: [
    { id: 'turntable', label: 'Turntable', also: 'dj decks' },
    { id: 'drum-machine', label: 'Drum Machine', also: 'beats pads launchpad' },
  ] },
  { title: 'Voice', items: [
    { id: 'voice', label: 'Voice', type: 'voice', also: 'singing vocals singer choir' },
  ] },
]

const BY_ID = new Map<string, CatalogInstrument>(INSTRUMENT_GROUPS.flatMap((g) => g.items).map((i) => [i.id, i]))

/** The groups with only what matches a search: by name, another word for it, or its group. */
export function findInstruments(query: string): typeof INSTRUMENT_GROUPS {
  const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const words = plain(query).split(/[\s-]+/).filter(Boolean)
  if (!words.length) return INSTRUMENT_GROUPS
  return INSTRUMENT_GROUPS
    .map((g) => ({ ...g, items: g.items.filter((i) => { const text = plain(`${i.label} ${i.also ?? ''} ${g.title}`); return words.every((w) => text.includes(w)) }) }))
    .filter((g) => g.items.length)
}

/** The profile fields for a pick (catalog ids, or free text from "Other:"), main first. */
export function instrumentFields(picked: string[]): { instrument: InstrumentType; instrumentName?: string; instruments: string[] } {
  const labels = picked.map((p) => BY_ID.get(p)?.label ?? p)
  const main = BY_ID.get(picked[0])
  if (main?.type) return { instrument: main.type, instruments: labels }
  return { instrument: 'other', instrumentName: labels[0], instruments: labels }
}

export const EXPERIENCE: { value: ExperienceLevel; label: string; line: string }[] = [
  { value: 'beginner', label: 'Beginner', line: 'Learning the basics' },
  { value: 'intermediate', label: 'Intermediate', line: 'A solid foundation' },
  { value: 'advanced', label: 'Advanced', line: 'Years of playing' },
  { value: 'professional', label: 'Professional', line: 'Music is my work' },
]

/** The minutes the "how long" picker offers. */
export const MINUTES = [5, 10, 15, 20, 25, 30, 40, 45, 60, 75, 90, 120]

export const MINUTE_LINES: Record<number, string> = {
  5: 'Every minute counts!', 10: 'Short and sweet.', 15: 'A quick daily dose.', 20: 'Nice and steady.',
  25: 'Good rhythm.', 30: 'A solid half hour. Nice!', 40: "Now we're playing.", 45: 'Serious practice!',
  60: 'A full hour? Impressive.', 75: 'Big goals!', 90: 'Wow, dedicated!', 120: 'Practice like a pro!',
}

/** Streak goals, each a step up from the last. */
export const STREAK_GOALS: { days: number; label: string }[] = [
  { days: 7, label: 'Warm-up' },
  { days: 14, label: 'On a roll' },
  { days: 30, label: 'Habit maker' },
  { days: 50, label: 'Legend' },
  { days: 100, label: 'Century' },
  { days: 200, label: 'Marathon' },
  { days: 365, label: 'A whole year' },
]

/** The four goals worth offering once `reached` days are behind you. */
export function nextGoals(reached: number): { days: number; label: string }[] {
  const ahead = STREAK_GOALS.filter((g) => g.days > reached)
  if (ahead.length >= 4) return ahead.slice(0, 4)
  // Near the top of the list: carry on past it, a year at a time.
  const more = [1, 2, 3, 4].map((k) => {
    const days = Math.max(365, Math.ceil(reached / 365) * 365) + 365 * (k - (reached >= 365 ? 0 : 1))
    return { days, label: `${Math.round(days / 365)} years` }
  })
  return [...ahead, ...more.filter((g) => g.days > reached && !ahead.some((a) => a.days === g.days))].slice(0, 4)
}
