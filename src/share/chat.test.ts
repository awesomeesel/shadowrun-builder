import { beforeEach, describe, expect, it } from 'vitest'
import { addCharacter } from '../db/characters'
import { db, type Campaign, type ChatMessage } from '../db/db'
import { createCharacter } from '../model/character'
import { createCampaign, joinCampaign, lookupCampaign, setTransport } from './campaigns'
import { canSee, ChatRulesError, clearChat, deleteChatMessage, postChat, watchChat } from './chat'
import { memoryServer } from './transport'

async function until(check: () => Promise<boolean>, ms = 3000) {
  const end = Date.now() + ms
  while (!(await check())) {
    if (Date.now() > end) throw new Error('timed out')
    await new Promise((r) => setTimeout(r, 10))
  }
}

describe('campaign chat', () => {
  let server: ReturnType<typeof memoryServer>
  beforeEach(async () => {
    server = memoryServer()
    await Promise.all([db.characters.clear(), db.campaigns.clear(), db.chatMessages.clear()])
  })

  async function asDevice(uid: string, campaigns: Campaign[]) {
    setTransport(server.client(uid))
    await db.campaigns.clear()
    await db.campaigns.bulkPut(campaigns)
  }

  it('lets players and the GM talk, sealed, and only the author or the GM delete', async () => {
    await asDevice('gm', [])
    const campaign = await createCampaign('Seattle Nights', '')
    const gmCampaigns = await db.campaigns.toArray()
    await postChat(campaign, { from: { kind: 'npc', name: 'Mr. Johnson' }, text: 'Meet me at the skybar.' })

    await asDevice('ann', [])
    const found = await lookupCampaign(campaign.code, '')
    if (!found.ok) throw new Error('not found')
    const ann = await addCharacter({ ...createCharacter(), name: 'Ann' })
    const joined = await joinCampaign(found, '', [ann.id])
    const stop = watchChat(joined)
    await postChat(joined, { from: { kind: 'runner', name: 'Ann', characterId: ann.id }, text: 'On my way.' })
    await until(async () => (await db.chatMessages.count()) === 2)
    const messages = (await db.chatMessages.toArray()).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    expect(messages.map((m) => `${m.from.name}: ${m.text}`)).toEqual([
      'Mr. Johnson: Meet me at the skybar.',
      'Ann: On my way.',
    ])
    expect(JSON.stringify([...server.chats.get(campaign.id)!.values()])).not.toContain('skybar')

    // Ann can't delete the Johnson's message, but can delete her own.
    await expect(deleteChatMessage(messages[0])).rejects.toThrow(/permission/)
    await deleteChatMessage(messages[1])
    await until(async () => (await db.chatMessages.count()) === 1)
    stop()

    await asDevice('gm', gmCampaigns)
    await clearChat(campaign)
    expect(server.chats.get(campaign.id)!.size).toBe(0)
  })

  it('explains when the server has no chat rules yet', async () => {
    await asDevice('gm', [])
    const campaign = await createCampaign('Seattle Nights', '')
    setTransport({
      ...server.client('gm'),
      postChat: async () => Promise.reject(new Error('Missing or insufficient permissions.')),
    })
    await expect(postChat(campaign, { from: { kind: 'gm', name: 'GM' }, text: 'hi' })).rejects.toBeInstanceOf(
      ChatRulesError,
    )
  })

  it('shows a whisper only to its sender, the runner it’s for, and the GM', () => {
    const whisper = { author: 'ann', to: 'bo-runner' } as ChatMessage
    expect(canSee(whisper, { uid: 'ann', gm: false })).toBe(true)
    expect(canSee(whisper, { uid: 'bo', characterId: 'bo-runner', gm: false })).toBe(true)
    expect(canSee(whisper, { uid: 'cy', characterId: 'cy-runner', gm: false })).toBe(false)
    expect(canSee(whisper, { uid: 'gm', gm: true })).toBe(true)
    expect(canSee({ author: 'ann' } as ChatMessage, { uid: 'cy', gm: false })).toBe(true)
  })
})
