import { beforeEach, describe, expect, it } from 'vitest'
import { addCharacter } from '../db/characters'
import { db, type Campaign } from '../db/db'
import { CharacterSchema, createCharacter } from '../model/character'
import { adoptOldSessions, campaignSessions, endSession, startSession } from '../rules/sr6/play'
import { applyDowntime, emptyPlan } from '../rules/sr6/downtime'
import { createCampaign, joinCampaign, lookupCampaign, setShared, setTransport, watchCampaign } from './campaigns'
import { isLive, publishSession, watchSession } from './sessionBoard'
import { memoryServer } from './transport'

async function until(check: () => Promise<boolean>, ms = 3000) {
  const end = Date.now() + ms
  while (!(await check())) {
    if (Date.now() > end) throw new Error('timed out')
    await new Promise((r) => setTimeout(r, 10))
  }
}

describe('playing in a campaign', () => {
  let server: ReturnType<typeof memoryServer>
  beforeEach(async () => {
    server = memoryServer()
    await Promise.all([db.characters.clear(), db.campaigns.clear(), db.sharedSheets.clear(), db.sessionBoards.clear()])
  })

  async function asDevice(uid: string, campaigns: Campaign[]) {
    setTransport(server.client(uid))
    await db.campaigns.clear()
    await db.campaigns.bulkPut(campaigns)
  }

  it('plays one runner per campaign: joining or switching takes the other out', async () => {
    await asDevice('gm', [])
    const campaign = await createCampaign('Seattle Nights', '')
    await asDevice('player', [])
    const found = await lookupCampaign(campaign.code, '')
    if (!found.ok) throw new Error('not found')
    const sly = await addCharacter({ ...createCharacter(), name: 'Sly' })
    const ace = await addCharacter({ ...createCharacter(), name: 'Ace' })

    await joinCampaign(found, '', [sly.id, ace.id])
    expect((await db.campaigns.get(campaign.id))?.characterIds).toEqual([sly.id])
    await joinCampaign(found, '', [ace.id])
    expect((await db.campaigns.get(campaign.id))?.characterIds).toEqual([ace.id])
    await setShared(campaign.id, sly.id, true)
    expect((await db.campaigns.get(campaign.id))?.characterIds).toEqual([sly.id])
    expect([...(server.sheets.get(campaign.id)?.keys() ?? [])]).toEqual([`player_${sly.id}`])
  })

  it('lets teammates see each other, and everyone see the GM’s session', async () => {
    await asDevice('gm', [])
    const campaign = await createCampaign('Seattle Nights', '')
    const gmCampaigns = await db.campaigns.toArray()

    await asDevice('ann', [])
    const found = await lookupCampaign(campaign.code, '')
    if (!found.ok) throw new Error('not found')
    const ann = await addCharacter({ ...createCharacter(), name: 'Ann' })
    await joinCampaign(found, '', [ann.id])
    const annCampaigns = await db.campaigns.toArray()

    await asDevice('bo', [])
    const bo = await addCharacter({ ...createCharacter(), name: 'Bo' })
    const joined = await joinCampaign(found, '', [bo.id])
    const stopTeam = watchCampaign(joined)
    const stopSession = watchSession(joined)
    await until(async () => (await db.sharedSheets.where('roomId').equals(campaign.id).count()) === 2)
    const names = (await db.sharedSheets.where('roomId').equals(campaign.id).toArray()).map((s) => s.character.name)
    expect(names.sort()).toEqual(['Ann', 'Bo'])

    await asDevice('gm', gmCampaigns)
    await publishSession(gmCampaigns[0], {
      id: 'night-1',
      title: 'Session 1',
      startedAt: new Date().toISOString(),
      endedAt: null,
    })
    await until(async () => isLive((await db.sessionBoards.get(campaign.id))?.session))

    // Players can't start or end the GM's session.
    await asDevice('ann', annCampaigns)
    await expect(publishSession(annCampaigns[0], null)).rejects.toThrow(/permission/)
    stopTeam()
    stopSession()
  })
})

describe('campaign logs', () => {
  it('logs sessions and downtime under the campaign, and adopts older ones', () => {
    const old = endSession(startSession(CharacterSchema.parse({}), 'Before campaigns'), {
      clearStun: true,
      clearPhysical: false,
    })
    expect(old.sessions[0].campaignId).toBeUndefined()
    const adopted = adoptOldSessions(old, 'room-1')
    expect(campaignSessions(adopted, 'room-1').map((s) => s.title)).toEqual(['Before campaigns'])
    expect(adoptOldSessions(adopted, 'room-2')).toBe(adopted)

    let c = startSession(adopted, 'Session 2', new Date(), { campaignId: 'room-1', gmSessionId: 'night-2' })
    c = endSession(c, { clearStun: true, clearPhysical: false })
    expect(c.sessions.at(-1)).toMatchObject({ campaignId: 'room-1', gmSessionId: 'night-2' })
    c = applyDowntime(c, { ...emptyPlan(7), campaignId: 'room-1' })
    expect(campaignSessions(c, 'room-1').map((s) => s.kind)).toEqual(['session', 'session', 'downtime'])
  })
})

describe('campaign rules', () => {
  it('sends the GM’s karma rate to the players', async () => {
    const { publishSettings, watchSettings, campaignSettings } = await import('./settingsBoard')
    const server = memoryServer()
    await Promise.all([db.characters.clear(), db.campaigns.clear()])
    setTransport(server.client('gm'))
    const campaign = await createCampaign('Seattle Nights', '')
    expect(campaignSettings(campaign).karmaRate).toBe(2000)
    await publishSettings({ ...campaign, karmaRate: 3000 })

    setTransport(server.client('player'))
    await db.campaigns.clear()
    const found = await lookupCampaign(campaign.code, '')
    if (!found.ok) throw new Error('not found')
    const runner = await addCharacter({ ...createCharacter(), name: 'Sly' })
    const joined = await joinCampaign(found, '', [runner.id])
    const stop = watchSettings(joined)
    await until(async () => (await db.campaigns.get(campaign.id))?.karmaRate === 3000)
    await expect(publishSettings(joined)).rejects.toThrow(/permission/)
    stop()
  })
})
