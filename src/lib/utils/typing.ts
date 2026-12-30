import type { ChangeEvent, CompositionEvent, KeyboardEvent } from 'react'

/*
 * Chinese, Japanese and Korean keyboards "compose": the letters typed so
 * far (Pinyin "du ke") wait, underlined, until a word is picked. Rewriting
 * the box during that (taking out the space) makes iOS paste the word in
 * again, so "duke" became "dukedukeduke"; and the Enter that picks a word
 * is not an Enter to send.
 */

/** A real Enter: not the one that picks a word on such a keyboard (Safari marks it 229). */
export const enterKey = (e: KeyboardEvent) => e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229

/** For a box that tidies what's typed: tidied once the word is picked, untouched while composing. */
export function tidyWhenPicked(tidy: (v: string) => string, set: (v: string) => void) {
  return {
    onChange: (e: ChangeEvent<HTMLInputElement>) => set((e.nativeEvent as InputEvent).isComposing ? e.target.value : tidy(e.target.value)),
    onCompositionEnd: (e: CompositionEvent<HTMLInputElement>) => set(tidy(e.currentTarget.value)),
  }
}
