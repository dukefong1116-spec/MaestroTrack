/** A title written before a surname: "Ms. Rivera" is one name, not "Ms.". */
const TITLE = /^(mr|mrs|ms|mx|miss|dr|prof|mme)\.?$/i

/**
 * How a short line calls a teacher: their first name, or the title and
 * surname when the name starts with a title ("Ms. Rivera", never "Ms.").
 */
export function teacherCallName(name: string | null | undefined): string | undefined {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return undefined
  return TITLE.test(words[0]) && words[1] ? `${words[0]} ${words[1]}` : words[0]
}
