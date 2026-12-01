/**
 * The campaign's chat: everyone in it (players and the GM) posts, sealed with
 * the campaign's key like everything else. The GM can speak as a character
 * from the cast (Mr. Johnson to the team); a whisper is shown only to the
 * runner it's for (and the GM). Legwork rolls are posted here too, so the GM
 * sees them and can reveal what was found.
 */
import { db, type Campaign, type ChatMessage } from '../db/db'
import { campaignKey, getTransport } from './campaigns'
import { seal, unseal } from './crypto'
import type { ChatDoc } from './transport'

export type ChatPayload = Pick<ChatMessage, 'from' | 'text' | 'to' | 'toName' | 'legwork'>

/** Longest message, so a sealed one stays well under the server's limit. */
export const MAX_CHAT_LENGTH = 2000

export class ChatRulesError extends Error {
  constructor() {
    super('The server refused the message. The GM needs to publish the newest Firebase rules (they add the chat).')
  }
}

/** Post to the campaign's chat. */
export async function postChat(campaign: Campaign, payload: ChatPayload): Promise<void> {
  const t = await getTransport()
  const message = { ...payload, text: payload.text.slice(0, MAX_CHAT_LENGTH) }
  const doc: ChatDoc = {
    author: await t.userId(),
    data: await seal(await campaignKey(campaign), message),
    createdAt: new Date().toISOString(),
  }
  try {
    await t.postChat(campaign.id, doc)
  } catch (error) {
    if (/permission|insufficient/i.test(String(error))) throw new ChatRulesError()
    throw error
  }
}

/** Keep this device's copy of a campaign's newest chat messages. */
export function watchChat(campaign: Campaign, onError?: (message: string) => void): () => void {
  let stop: (() => void) | null = null
  let stopped = false
  void (async () => {
    try {
      const t = await getTransport()
      const key = await campaignKey(campaign)
      if (stopped) return
      stop = t.watchChat(
        campaign.id,
        (docs) =>
          void (async () => {
            const messages: ChatMessage[] = []
            for (const [messageId, doc] of docs) {
              try {
                const payload = await unseal<ChatPayload>(key, doc.data)
                messages.push({
                  ...payload,
                  id: `${campaign.id}/${messageId}`,
                  roomId: campaign.id,
                  messageId,
                  author: doc.author,
                  createdAt: doc.createdAt,
                })
              } catch {
                // Not sealed with this campaign's key; skip it.
              }
            }
            await db.transaction('rw', db.chatMessages, async () => {
              await db.chatMessages.where('roomId').equals(campaign.id).delete()
              await db.chatMessages.bulkPut(messages)
            })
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

/** The author (or the GM) takes a message back. */
export async function deleteChatMessage(message: ChatMessage): Promise<void> {
  const t = await getTransport()
  await t.deleteChat(message.roomId, message.messageId)
}

/** GM: empty the chat for everyone. */
export async function clearChat(campaign: Campaign): Promise<void> {
  const t = await getTransport()
  for (const m of await db.chatMessages.where('roomId').equals(campaign.id).toArray()) {
    await t.deleteChat(campaign.id, m.messageId)
  }
}

/** Whether this device should show a message: whispers only to their sender, the runner they're for, and the GM. */
export function canSee(message: ChatMessage, me: { uid: string; characterId?: string; gm: boolean }): boolean {
  if (!message.to) return true
  return me.gm || message.author === me.uid || message.to === me.characterId
}

const READ_KEY = (roomId: string) => `chatRead:${roomId}`

/** When this device last looked at the chat. */
export function lastRead(roomId: string): string {
  return localStorage.getItem(READ_KEY(roomId)) ?? ''
}

export function markRead(roomId: string, at = new Date().toISOString()): void {
  if (localStorage.getItem(READ_KEY(roomId)) === at) return
  localStorage.setItem(READ_KEY(roomId), at)
  // Missed calls read now go away.
  window.dispatchEvent(new Event('commlink-calls'))
}
