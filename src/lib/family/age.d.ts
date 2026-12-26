export const CHILD_DOMAIN: string
export function childEmail(id: string): string
export function isChildEmail(email: string | null | undefined): boolean
export function birthdayOf(year: number, month: number, day: number, today: string): string | null
export function isBirthday(b: unknown, today: string): boolean
export function turns13(birthday: string): string
export function isUnder13(birthday: string, today: string): boolean
export function ageOn(birthday: string, today: string): number
