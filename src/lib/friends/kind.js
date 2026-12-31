/**
 * Keeping friend chat kind (App Store guideline 1.2: filter objectionable
 * content). A short list, matched on whole words after undoing the usual
 * disguises (f*ck, sh1t, $lut), so "class" or "Scunthorpe" pass. The app
 * stops a rude message before it is sent; anything that still arrives
 * (an older app, a new word) shows masked, in the chat, the bell and the
 * push. Reporting and blocking stay the real answer.
 */
const STEMS = ['fuck', 'fuk', 'shit', 'bitch', 'cunt', 'slut', 'whore', 'nigg', 'fagg', 'retard', 'motherf', 'asshole', 'bastard', 'wank', 'twat', 'pussy', 'dildo', 'horny', 'penis', 'vagina', 'boner']
const WORDS = new Set(['ass', 'arse', 'dick', 'dicks', 'cock', 'cocks', 'tits', 'boobs', 'porn', 'nude', 'nudes', 'sex', 'sexy', 'rape', 'kys', 'fag', 'fags', 'hoe', 'hoes', 'stfu', 'wtf', 'milf'])
const PHRASES = ['kill yourself', 'kill urself', 'go die', '操你', '傻逼', '煞笔', '他妈的', '草泥马', '婊子', '贱人', '去死', '你妈的', '屌', '鸡巴']
const UNDO = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i', '*': 'u' }

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const PHRASE = new RegExp(PHRASES.map((p) => esc(p).replace(/ /g, '\\s+')).join('|'), 'giu')
const plain = (w) => w.toLowerCase().replace(/[013457@$!*]/g, (c) => UNDO[c]).replace(/(.)\1{2,}/g, '$1$1')
const badWord = (w) => { const p = plain(w); return WORDS.has(p) || WORDS.has(p.replace(/(.)\1+/g, '$1')) || STEMS.some((s) => p.startsWith(s)) }
const TOKEN = /[\p{L}\p{N}@$!*]+/gu

/** Is there anything rude in it? */
export function rude(text) {
  if (typeof text !== 'string' || !text) return false
  PHRASE.lastIndex = 0
  if (PHRASE.test(text)) return true
  return (text.match(TOKEN) ?? []).some(badWord)
}

/** The same text with each rude word or phrase as ••••. */
export function mask(text) {
  if (typeof text !== 'string' || !text) return text
  // The quick reply kept in its old spelling (see quickSaved in flag.ts).
  if (text === 'Practising now') return 'Practicing now'
  return text.replace(PHRASE, '••••').replace(TOKEN, (w) => (badWord(w) ? '••••' : w))
}
