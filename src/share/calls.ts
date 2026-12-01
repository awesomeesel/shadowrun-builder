import type { Campaign, ChatMessage } from '../db/db'

/** Calls only ring for this long after the whisper was sent. */
export const FRESH_MS = 6 * 60 * 60 * 1000

/**
 * The whispers that should ring on this device: from the GM (as the GM or as
 * someone from the cast) to a runner this device plays in an open campaign,
 * sent after calls started ringing here, recent, and not already read in the
 * commlink. Oldest first.
 */
export function incomingCalls(
  messages: ChatMessage[],
  campaigns: Campaign[],
  options: { since: string; now: number; readAt: (roomId: string) => string },
): { message: ChatMessage; campaign: Campaign }[] {
  const mine = new Map(
    campaigns
      .filter((c) => c.role === 'player' && !c.closed)
      .flatMap((c) => c.characterIds.map((id) => [id, c] as const)),
  )
  const fresh = options.now - FRESH_MS
  return messages
    .filter(
      (m) =>
        !!m.to &&
        mine.has(m.to) &&
        (m.from.kind === 'gm' || m.from.kind === 'npc') &&
        m.createdAt > options.since &&
        Date.parse(m.createdAt) > fresh &&
        m.createdAt > options.readAt(m.roomId),
    )
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((m) => ({ message: m, campaign: mine.get(m.to!)! }))
}

const MISSED_KEY = 'commlinkCallsMissed'
/** Fired when missed calls or read marks change, so the pages showing them update. */
export const CALLS_EVENT = 'commlink-calls'

export function missedIds(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(MISSED_KEY) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

/** A call ignored: it stays as a missed call until the message is read in the commlink. */
export function markMissed(id: string): void {
  const ids = [...missedIds(), id].slice(-100)
  localStorage.setItem(MISSED_KEY, JSON.stringify(ids))
  window.dispatchEvent(new Event(CALLS_EVENT))
}

/** Missed calls in one campaign: ignored, and not read in the commlink since. */
export function missedCalls(messages: ChatMessage[], missed: Set<string>, readAt: string): ChatMessage[] {
  return messages
    .filter((m) => missed.has(m.id) && m.createdAt > readAt)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}
