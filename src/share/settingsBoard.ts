/**
 * Campaign rules the GM sets for everyone, on the campaign's board (sealed,
 * like everything else). For now: how much nuyen a karma is worth when
 * runners swap one for the other.
 */
import { db, type Campaign } from '../db/db'
import { DEFAULT_KARMA_RATE } from '../rules/sr6/play'
import { campaignKey, getTransport } from './campaigns'
import { seal, unseal } from './crypto'

export interface CampaignSettings {
  karmaRate: number
}

export function campaignSettings(campaign: Pick<Campaign, 'karmaRate'>): CampaignSettings {
  return { karmaRate: campaign.karmaRate && campaign.karmaRate > 0 ? campaign.karmaRate : DEFAULT_KARMA_RATE }
}

/** GM: publish the campaign's rules for the players. */
export async function publishSettings(campaign: Campaign, settings = campaignSettings(campaign)): Promise<void> {
  const t = await getTransport()
  await t.putBoard(campaign.id, 'settings', {
    data: await seal(await campaignKey(campaign), settings),
    updatedAt: new Date().toISOString(),
  })
}

/** Player: keep the GM's rules on this device's copy of the campaign. */
export function watchSettings(campaign: Campaign, onError?: (message: string) => void): () => void {
  let stop: (() => void) | null = null
  let stopped = false
  void (async () => {
    try {
      const t = await getTransport()
      const key = await campaignKey(campaign)
      if (stopped) return
      stop = t.watchBoard(
        campaign.id,
        'settings',
        (doc) =>
          void (async () => {
            if (!doc) return
            try {
              const settings = await unseal<CampaignSettings>(key, doc.data)
              if (settings.karmaRate > 0) await db.campaigns.update(campaign.id, { karmaRate: settings.karmaRate })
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
