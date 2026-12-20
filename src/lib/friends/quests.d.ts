export type QuestType =
  | 'together' | 'sameday' | 'samehour' | 'firstweek' | 'little' | 'weekend' | 'early' | 'ownbest' | 'even'
  | 'relight' | 'welcome' | 'wheel' | 'sight' | 'scales' | 'improv' | 'polish' | 'concert' | 'swap' | 'deep' | 'plan'
export type QuestLevel = 'easy' | 'medium' | 'hard'
export type QuestKind = 'sum' | 'each' | 'joint' | 'for'

export interface QuestDef { level: QuestLevel; kind: QuestKind; unit: string; goal?: number; trust?: boolean; title: string; text: string }

/** friendships/{pair}.quest — written only by the server. */
export interface Quest {
  type: QuestType
  level: QuestLevel
  /** First and last day, by the starter's calendar; 7 days. */
  start: string
  end: string
  members: [string, string]
  by?: string
  at?: string
  goal?: number
  goals?: Record<string, number>
  /** A 'for' quest: the friend it's for. */
  for?: string
  score?: Record<string, number>
  done: boolean
  rewarded?: boolean
  /** Swap a piece: who has said they learned it. */
  marked?: Record<string, boolean>
}

export interface QuestCtx {
  today: string
  members: [string, string]
  minutes: Record<string, Record<string, number>>
  since?: string
  duet?: { on: boolean; count?: number; best?: number }
  concert?: boolean
  recent?: string[]
}

export const QUEST_DAYS: number
export const QUESTS_MAX: number
export const QUEST_FREEZES_PER_MONTH: number
export const FRESH_DAYS: number
export const SWAP_HOURS: number
export const REWARD: Record<QuestLevel, { freezes: number; badge: 'quest' | 'gold' | null }>
export const QUESTS: Record<QuestType, QuestDef>
export const LEVELS: QuestLevel[]
export function questText(type: QuestType, goal: number, friendName?: string): string
export function mondayOf(day: string): string
export function usualWeek(minutes: Record<string, number> | undefined, today: string): number
export function togetherGoal(a: Record<string, number> | undefined, b: Record<string, number> | undefined, today: string): number
export function eligible(ctx: QuestCtx): QuestType[]
export function weeklyDraw(pair: string, week: string, types: QuestType[]): QuestType[]
export function questGoals(type: QuestType, ctx: QuestCtx): { goal?: number; goals?: Record<string, number>; for?: string }
export function questProgress(quest: Quest, practice: Record<string, { minutes?: Record<string, number>; sessions?: unknown[]; tz?: number }>): Quest
export function goalFor(quest: Quest, uid: string): number
export function questRow(quest: Quest, who: string): { n: number; goal: number; fill: number } | null
export function isDone(quest: Quest, score: Record<string, number>): boolean
export function questShares(quest: Quest, uid: string, friend: string): { mine: number; theirs: number; total: number }
export function questRunning(quest: Quest | null | undefined, today: string): boolean
export function questOf(f: { quest?: unknown; members: [string, string] } | null | undefined): Quest | null
