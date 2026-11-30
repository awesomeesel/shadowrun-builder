import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef } from 'react'
import { db, type PlayerJob } from '../db/db'
import { ensureGmAccess, isSharingConfigured, syncCampaign, watchCampaign } from './campaigns'
import { watchInbox, watchOutbox } from './messages'
import { playerJobs, publishJobs, watchJobs } from './jobBoard'
import { mapPayloads, publishMap, watchMap, type MapPayload } from './mapBoard'
import { watchSketch } from './sketchBoard'
import { watchSession } from './sessionBoard'
import { watchChat } from './chat'
import { campaignSettings, publishSettings, watchSettings } from './settingsBoard'
import { EncounterSchema } from '../model/encounter'

/** GM access already checked this visit, per campaign and whether it had a GM key. */
const checkedAccess = new Set<string>()

/** The job list last published per campaign on this device, so unchanged lists aren't sent again. */
const published = new Map<string, string>()
/** The same for the campaign's rules. */
const publishedSettings = new Map<string, string>()
/** The same for the battle map. */
const publishedMaps = new Map<string, string>()
/** Campaigns that showed a map during this visit, so hiding it is noticed. */
const mapShownBefore = new Set<string>()

/** Wait this long after the last change before sending, so a burst of clicks is one upload. */
const DEBOUNCE_MS = 2500
const RETRY_MS = 60_000

/**
 * Runs in the background on every page: sends players' shared characters when
 * they change, and keeps live copies of the campaigns' sheets (the GM's
 * runners, a player's teammates), boards and messages.
 */
export function ShareSync() {
  const campaigns = useLiveQuery(() => db.campaigns.toArray())
  // A cheap fingerprint of every character's last change.
  const versions = useLiveQuery(async () => {
    const list: string[] = []
    await db.characters.each((c) => list.push(`${c.id}:${c.updatedAt}`))
    return list.sort().join('|')
  })
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const sharing = (campaigns ?? []).filter((c) => !c.closed && c.characterIds.length > 0)
  const sharingKey = sharing.map((c) => `${c.id}:${c.characterIds.join(',')}`).join('|')

  // Player side: push changes after a short pause, and retry now and then while offline.
  useEffect(() => {
    if (!isSharingConfigured() || !sharingKey) return
    const run = () => {
      for (const id of sharingKey.split('|').map((s) => s.split(':')[0])) void syncCampaign(id)
    }
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(run, DEBOUNCE_MS)
    const retry = setInterval(run, RETRY_MS)
    window.addEventListener('online', run)
    return () => {
      if (timer.current) clearTimeout(timer.current)
      clearInterval(retry)
      window.removeEventListener('online', run)
    }
  }, [sharingKey, versions])

  const gmKey = (campaigns ?? [])
    .filter((c) => c.role === 'gm')
    .map((c) => c.id)
    .join('|')

  // GM side: live copies of every campaign this device runs.
  useEffect(() => {
    if (!isSharingConfigured() || !gmKey) return
    const stops: (() => void)[] = []
    let cancelled = false
    void db.campaigns.bulkGet(gmKey.split('|')).then((list) => {
      if (cancelled) return
      for (const campaign of list) {
        if (!campaign) continue
        const onError = (error: string) => void db.campaigns.update(campaign.id, { error })
        stops.push(watchCampaign(campaign, onError), watchOutbox(campaign), watchSession(campaign), watchChat(campaign))
      }
    })
    return () => {
      cancelled = true
      stops.forEach((stop) => stop())
    }
  }, [gmKey])

  // GM side: make sure this device may send to the players (unlocking it with the GM key from the
  // Drive backup if need be). Checked on opening, and again when a key arrives from the backup.
  const accessKey = (campaigns ?? [])
    .filter((c) => c.role === 'gm' && !c.closed)
    .map((c) => `${c.id}:${c.gmSecret ? 1 : 0}`)
    .join('|')
  useEffect(() => {
    if (!isSharingConfigured() || !accessKey) return
    for (const entry of accessKey.split('|')) {
      if (checkedAccess.has(entry)) continue
      checkedAccess.add(entry)
      ensureGmAccess(entry.split(':')[0]).catch(() => checkedAccess.delete(entry))
    }
  }, [accessKey])

  // GM side: publish each campaign's job list for the players when it changes.
  const jobsKey = JSON.stringify(
    (campaigns ?? []).filter((c) => c.role === 'gm' && !c.closed).map((c) => [c.id, playerJobs(c)]),
  )
  useEffect(() => {
    if (!isSharingConfigured()) return
    const timer = setTimeout(() => {
      for (const [id, jobs] of JSON.parse(jobsKey) as [string, PlayerJob[]][]) {
        const text = JSON.stringify(jobs)
        if (published.get(id) === text) continue
        const campaign = campaigns?.find((c) => c.id === id)
        if (!campaign) continue
        published.set(id, text)
        // Only GM devices may publish (see ensureGmAccess); others just don't.
        publishJobs(campaign, jobs).catch(() => published.delete(id))
      }
    }, 1500)
    return () => clearTimeout(timer)
    // campaigns is read for the latest copy; jobsKey decides when to run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobsKey])

  // GM side: publish each campaign's rules (the karma rate) when they change.
  const settingsKey = JSON.stringify(
    (campaigns ?? []).filter((c) => c.role === 'gm' && !c.closed).map((c) => [c.id, campaignSettings(c)]),
  )
  useEffect(() => {
    if (!isSharingConfigured()) return
    const timer = setTimeout(() => {
      for (const [id, settings] of JSON.parse(settingsKey) as [string, ReturnType<typeof campaignSettings>][]) {
        const text = JSON.stringify(settings)
        if (publishedSettings.get(id) === text) continue
        const campaign = campaigns?.find((c) => c.id === id)
        if (!campaign) continue
        publishedSettings.set(id, text)
        publishSettings(campaign, settings).catch(() => publishedSettings.delete(id))
      }
    }, 1500)
    return () => clearTimeout(timer)
    // campaigns is read for the latest copy; settingsKey decides when to run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsKey])

  // GM side: publish the battle map each campaign shows its players, or take it down.
  const mapEncounters = useLiveQuery(async () =>
    (await db.encounters.toArray()).filter((e) => e.campaignId && (e.map?.shown || mapShownBefore.has(e.campaignId))),
  )
  const mapSheets = useLiveQuery(() => db.sharedSheets.toArray())
  const gmCampaignIds = (campaigns ?? []).filter((c) => c.role === 'gm' && !c.closed).map((c) => c.id)
  const mapKey =
    mapEncounters && mapSheets
      ? JSON.stringify(
          gmCampaignIds.map((id) => [
            id,
            mapPayloads(
              mapEncounters.map((e) => EncounterSchema.parse(e)),
              mapSheets,
            ).get(id) ?? null,
          ]),
        )
      : ''
  useEffect(() => {
    if (!isSharingConfigured() || !mapKey) return
    const timer = setTimeout(() => {
      for (const [id, payload] of JSON.parse(mapKey) as [string, MapPayload | null][]) {
        const text = JSON.stringify(payload)
        // Nothing shown and nothing published yet: no need to write.
        if ((publishedMaps.get(id) ?? 'null') === text) continue
        const campaign = campaigns?.find((c) => c.id === id)
        if (!campaign) continue
        publishedMaps.set(id, text)
        if (payload) mapShownBefore.add(id)
        publishMap(campaign, payload).catch(() => publishedMaps.delete(id))
      }
    }, 800)
    return () => clearTimeout(timer)
    // campaigns is read for the latest copy; mapKey decides when to run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapKey])

  // Player side: the GM's jobs, map, sketch and session, and the team, for each joined campaign.
  const joinedKey = (campaigns ?? [])
    .filter((c) => c.role === 'player' && !c.closed)
    .map((c) => c.id)
    .join('|')
  useEffect(() => {
    if (!isSharingConfigured() || !joinedKey) return
    const stops: (() => void)[] = []
    let cancelled = false
    void db.campaigns.bulkGet(joinedKey.split('|')).then((list) => {
      if (cancelled) return
      for (const campaign of list)
        if (campaign)
          stops.push(
            watchJobs(campaign),
            watchMap(campaign),
            watchSketch(campaign),
            watchSession(campaign),
            watchSettings(campaign),
            watchChat(campaign),
            // Teammates' sheets, for the campaign page's team view.
            watchCampaign(campaign),
          )
    })
    return () => {
      cancelled = true
      stops.forEach((stop) => stop())
    }
  }, [joinedKey])

  // Player side: messages from the GM for each shared character.
  useEffect(() => {
    if (!isSharingConfigured() || !sharingKey) return
    const stops: (() => void)[] = []
    let cancelled = false
    void db.campaigns.bulkGet(sharingKey.split('|').map((s) => s.split(':')[0])).then((list) => {
      if (cancelled) return
      for (const campaign of list) {
        if (!campaign || campaign.closed) continue
        for (const characterId of campaign.characterIds) stops.push(watchInbox(campaign, characterId))
      }
    })
    return () => {
      cancelled = true
      stops.forEach((stop) => stop())
    }
  }, [sharingKey])

  return null
}
