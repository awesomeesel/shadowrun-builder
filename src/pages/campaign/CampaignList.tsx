import { useLiveQuery } from 'dexie-react-hooks'
import { Crown, PhoneMissed, Plus, Radio } from 'lucide-react'
import { Link } from 'react-router'
import { Portrait } from '../../components/art'
import { db } from '../../db/db'
import type { Character } from '../../model/character'
import { isSharingConfigured } from '../../share/campaigns'
import { isLive } from '../../share/sessionBoard'
import { useMissedCalls } from '../../share/useMissedCalls'

/**
 * The front page's campaigns: the ones you play in (with your runner) and the
 * ones you run, with a live mark while a session is on.
 */
export function CampaignList({ characters }: { characters: Character[] }) {
  const campaigns = useLiveQuery(() => db.campaigns.toArray())
  const boards = useLiveQuery(() => db.sessionBoards.toArray())
  if (!isSharingConfigured() || !campaigns) return null
  const open = campaigns.filter((c) => !c.closed || c.role === 'player').sort((a, b) => a.name.localeCompare(b.name))
  const liveIn = new Set((boards ?? []).filter((b) => isLive(b.session)).map((b) => b.roomId))
  const byId = new Map(characters.map((c) => [c.id, c]))

  return (
    <section className="mb-8">
      <div className="mb-3 flex items-center gap-2">
        <h2 className="mr-auto font-display text-sm tracking-widest text-muted uppercase">Campaigns · {open.length}</h2>
        <Link to="/join" className="btn px-2 py-1 text-xs">
          <Plus className="size-3.5" /> Join a campaign
        </Link>
      </div>
      {open.length === 0 ? (
        <div className="card p-4 text-sm text-muted">
          You play in a campaign: join with the code or QR code from your GM. Running one yourself? Start it on the{' '}
          <Link to="/gm" className="text-accent hover:underline">
            GM screen
          </Link>
          .
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {open.map((c) => {
            const runner = c.role === 'player' && c.characterIds.length === 1 ? byId.get(c.characterIds[0]) : undefined
            const live = liveIn.has(c.id)
            const playing = !!runner?.play.session
            return (
              <li key={c.id}>
                <Link
                  to={c.role === 'gm' ? `/gm/campaign/${c.id}` : `/campaign/${c.id}`}
                  className={`card flex items-center gap-3 p-3 transition-colors hover:border-accent/40 ${live ? 'border-accent/50' : ''}`}
                >
                  {runner ? (
                    <Portrait src={runner.portrait} metatype={runner.metatype} className="size-11" />
                  ) : (
                    <span className="grid size-11 place-items-center rounded-lg bg-surface">
                      {c.role === 'gm' ? (
                        <Crown className="size-5 text-amber" />
                      ) : (
                        <Radio className="size-5 text-accent" />
                      )}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-lg leading-tight">{c.name}</div>
                    <div className="truncate text-xs text-muted">
                      {c.closed
                        ? 'Closed by the GM'
                        : c.role === 'gm'
                          ? 'You run this'
                          : runner
                            ? `Playing ${runner.name}`
                            : c.characterIds.length > 1
                              ? 'Pick which runner you play'
                              : 'Pick a runner'}
                    </div>
                  </div>
                  {c.role === 'player' && <MissedBadge roomId={c.id} />}
                  {live && (
                    <span className="flex items-center gap-1 text-xs text-accent">
                      <span className="size-2 animate-pulse rounded-full bg-accent" />
                      {playing ? 'Playing' : 'Live'}
                    </span>
                  )}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function MissedBadge({ roomId }: { roomId: string }) {
  const missed = useMissedCalls(roomId)
  if (!missed.length) return null
  return (
    <span className="flex items-center gap-1 text-xs text-danger" title="Missed calls in the commlink">
      <PhoneMissed className="size-3.5" /> {missed.length}
    </span>
  )
}
