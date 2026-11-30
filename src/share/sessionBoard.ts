/**
 * The GM's session tonight, on the campaign's board (sealed, like everything
 * else). The GM starts and ends it; everyone in the campaign, the GM's other
 * devices too, keeps the latest copy and can join it with their runner.
 */
import { db, type Campaign, type LiveSession } from '../db/db'
import { campaignKey, getTransport } from './campaigns'
import { seal, unseal } from './crypto'

/** GM: start, end (with endedAt set) or clear the campaign's session. */
export async function publishSession(campaign: Campaign, session: LiveSession | null): Promise<void> {
  const t = await getTransport()
  const updatedAt = new Date().toISOString()
  await t.putBoard(campaign.id, 'session', {
    data: await seal(await campaignKey(campaign), { session }),
    updatedAt,
  })
  // This device sees it at once, before the server echoes it back.
  await db.sessionBoards.put({ roomId: campaign.id, session, updatedAt })
}

/** Keep this device's copy of a campaign's session up to date. */
export function watchSession(campaign: Campaign, onError?: (message: string) => void): () => void {
  let stop: (() => void) | null = null
  let stopped = false
  void (async () => {
    try {
      const t = await getTransport()
      const key = await campaignKey(campaign)
      if (stopped) return
      stop = t.watchBoard(
        campaign.id,
        'session',
        (doc) =>
          void (async () => {
            try {
              if (!doc) await db.sessionBoards.delete(campaign.id)
              else {
                const { session } = await unseal<{ session: LiveSession | null }>(key, doc.data)
                await db.sessionBoards.put({ roomId: campaign.id, session, updatedAt: doc.updatedAt })
              }
            } catch {
              // Not sealed with this campaign's key; ignore it.
            }
          })(),
        (error) => onError?.(error.message),
      )
    } catch (error) {
      onError?.(error instanceof Error ? error.message : String(error))
    }
  })()
  return () => {
    stopped = true
    stop?.()
  }
}

/** A session still running (started and not ended). */
export function isLive(session: LiveSession | null | undefined): session is LiveSession {
  return !!session && !session.endedAt
}
