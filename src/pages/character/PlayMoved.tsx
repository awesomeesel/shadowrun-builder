import { useLiveQuery } from 'dexie-react-hooks'
import { Radio } from 'lucide-react'
import { Link, Navigate, useOutletContext } from 'react-router'
import { db } from '../../db/db'
import type { CharacterContext } from './CharacterPage'
import { LedgerList } from './play/Money'
import { SessionLog } from './play/SessionLog'

/**
 * Play happens in a campaign now. The old Play tab address goes to the
 * campaign the runner plays in; a runner without one gets its logs here, so
 * nothing disappears, and a way to join.
 */
export function PlayMoved() {
  const { character, update } = useOutletContext<CharacterContext>()
  const campaign = useLiveQuery(
    async () =>
      (await db.campaigns
        .filter((c) => c.role === 'player' && !c.closed && c.characterIds.includes(character.id))
        .first()) ?? null,
    [character.id],
  )
  if (campaign === undefined) return null
  if (campaign) return <Navigate to={`/campaign/${campaign.id}`} replace />
  return (
    <div className="grid gap-4">
      <section className="card p-5">
        <h2 className="flex items-center gap-2 font-display text-2xl">
          <Radio className="size-5 text-accent" /> Play in a campaign
        </h2>
        <p className="mt-1 max-w-xl text-sm text-muted">
          Sessions, downtime and shopping happen in your GM’s campaign. Join it with the code or QR code from your GM,
          or with Share with GM at the top of this page; this runner’s logs go along with it.
        </p>
        <Link to="/join" className="btn btn-primary mt-3">
          Join a campaign
        </Link>
      </section>
      <SessionLog character={character} update={update} />
      <LedgerList update={update} entries={character.ledger} title="All money & karma changes" />
    </div>
  )
}
