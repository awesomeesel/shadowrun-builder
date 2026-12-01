import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, LogOut, Radio, Repeat, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Portrait } from '../../components/art'
import { RulesButton } from '../../components/RulesPanel'
import { SyncNotice } from '../../components/SyncNotice'
import { db, type Campaign, type LiveSession } from '../../db/db'
import { useCharacterDraft } from '../../hooks/useCharacterDraft'
import { CharacterSchema, migrateCharacter, type Character } from '../../model/character'
import { METATYPES } from '../../rules/sr6/metatypes'
import { adoptOldSessions } from '../../rules/sr6/play'
import { latestSheets, leaveCampaign, setShared } from '../../share/campaigns'
import { MentionProvider } from '../../notes/scope'
import { runnerRegister } from '../../notes/registers'
import { WhoIsWho } from '../../notes/WhoIsWho'
import { ChatDock } from '../../share/Commlink'
import { MissedCallsBar } from '../../share/MissedCalls'
import { GmInbox } from '../../share/GmInbox'
import { HandoutsSection } from '../../share/Handouts'
import { isLive } from '../../share/sessionBoard'
import { timeAgo } from '../../share/timeAgo'
import { BattleMapView } from '../character/play/BattleMapView'
import { PlayerJobs } from '../character/play/PlayerJobs'
import { SketchView } from '../character/play/SketchView'
import { PlayArea } from '../character/PlayTab'
import type { Update } from '../character/CharacterPage'
import { TeamSection } from './Team'

/**
 * A campaign as a player sees it: your runner, the GM's session tonight (join
 * it, or start your own), the play screen, the team, jobs, map, sketch and
 * handouts. One runner per campaign.
 */
export function PlayerCampaignPage() {
  const { id = '' } = useParams()
  const campaign = useLiveQuery(async () => (await db.campaigns.get(id)) ?? null, [id])
  const board = useLiveQuery(async () => (await db.sessionBoards.get(id)) ?? null, [id])

  if (campaign === undefined) return null
  if (campaign === null) {
    return (
      <div className="p-8 text-center">
        <p className="mb-4">This campaign isn’t on this device.</p>
        <Link to="/join" className="btn btn-primary mr-2">
          Join a campaign
        </Link>
        <Link to="/" className="btn">
          Home
        </Link>
      </div>
    )
  }
  const live = isLive(board?.session) ? board.session : null
  const runnerId = campaign.characterIds.length === 1 ? campaign.characterIds[0] : null

  return (
    <div>
      <header className="sticky top-0 z-10 border-b border-line bg-bg/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-8">
          <Link to="/" className="text-muted hover:text-fg" aria-label="Home">
            <ArrowLeft className="size-5" />
          </Link>
          <Radio className="size-5 text-accent" />
          <div className="mr-auto min-w-0">
            <h1 className="truncate font-display text-xl leading-tight font-semibold">{campaign.name}</h1>
            <div className="truncate text-xs text-muted">
              {campaign.closed
                ? 'The GM closed this campaign'
                : live
                  ? `Session on: ${live.title}${live.jobTitle ? ` · ${live.jobTitle}` : ''} · since ${new Date(live.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                  : campaign.lastSyncAt
                    ? `Synced ${timeAgo(campaign.lastSyncAt)}`
                    : 'Campaign'}
            </div>
          </div>
          {live && (
            <span className="flex items-center gap-1.5 rounded-full border border-accent/50 bg-accent/10 px-2 py-0.5 text-xs text-accent">
              <span className="size-2 animate-pulse rounded-full bg-accent" /> Live
            </span>
          )}
        </div>
      </header>
      <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:px-8">
        {campaign.error && !campaign.closed && (
          <p className="rounded-lg border border-amber/50 bg-amber/10 p-3 text-sm text-amber">{campaign.error}</p>
        )}
        {runnerId ? (
          <RunnerPlay key={runnerId} campaign={campaign} runnerId={runnerId} live={live} />
        ) : (
          <PickRunner campaign={campaign} />
        )}
        <TeamSection roomId={campaign.id} mine={runnerId ?? undefined} />
        <LeaveCampaign campaign={campaign} />
      </main>
      <RulesButton />
    </div>
  )
}

/** The runner played here: their play screen, messages from the GM, and the campaign's boards between sessions. */
function RunnerPlay({ campaign, runnerId, live }: { campaign: Campaign; runnerId: string; live: LiveSession | null }) {
  const { character, update } = useCharacterDraft(runnerId)
  const teammates = useLiveQuery(
    async () => latestSheets(await db.sharedSheets.where('roomId').equals(campaign.id).toArray()),
    [campaign.id],
  )
  const jobs = useLiveQuery(async () => (await db.jobBoards.get(campaign.id))?.jobs ?? [], [campaign.id])
  const [switching, setSwitching] = useState(false)

  // Sessions logged before campaigns had their own logs belong here now; nothing is dropped.
  const needsAdopting = !!character?.sessions.some((s) => !s.campaignId)
  useEffect(() => {
    if (needsAdopting) update((c) => adoptOldSessions(c, campaign.id))
  }, [needsAdopting, campaign.id, update])

  if (character === undefined) return null
  if (character === null) {
    return (
      <div className="card p-4 text-sm">
        The runner you played here isn’t on this device any more. <PickRunner campaign={campaign} inline />
      </div>
    )
  }

  const register = runnerRegister(
    character,
    (teammates ?? []).map((t) => t.character),
    jobs ?? [],
  )
  return (
    <MentionProvider sources={register.sources} known={register.known}>
      <>
        <section className="card flex flex-wrap items-center gap-3 p-3">
          <Portrait src={character.portrait} metatype={character.metatype} className="size-12" />
          <div className="mr-auto min-w-0">
            <div className="text-xs tracking-wider text-muted uppercase">Your runner</div>
            <Link to={`/character/${character.id}`} className="block truncate font-display text-xl hover:text-accent">
              {character.name}
            </Link>
            <div className="truncate text-xs text-muted">
              {METATYPES[character.metatype].name}
              {character.concept && ` · ${character.concept}`}
            </div>
          </div>
          <Link to={`/character/${character.id}`} className="btn text-xs">
            <UserRound className="size-4" /> Sheet
          </Link>
          {!character.play.session && (
            <button className="btn text-xs" onClick={() => setSwitching(!switching)}>
              <Repeat className="size-4" /> Switch runner
            </button>
          )}
        </section>
        {switching && <PickRunner campaign={campaign} />}
        <MissedCallsBar roomId={campaign.id} />
        <SyncNotice characterId={character.id} name={character.name} />
        <GmInbox character={character} update={update} />
        <PlayArea character={character} update={update} place={{ campaignId: campaign.id, live }} />
        <ChatDock campaign={campaign} me={{ kind: 'runner', name: character.name, characterId: character.id }} />
        {!character.play.session && <CampaignBoards character={character} update={update} />}
        <WhoIsWho hint="everyone written with @ in your notes" />
      </>
    </MentionProvider>
  )
}

/** Jobs, map, sketch and handouts between sessions (during one, the play screen shows them). */
function CampaignBoards({ character, update }: { character: Character; update: Update }) {
  return (
    <section className="grid gap-4 lg:grid-cols-2">
      <BattleMapView characterId={character.id} />
      <SketchView characterId={character.id} />
      <PlayerJobs characterId={character.id} character={character} update={update} />
      <HandoutsSection characterId={character.id} />
    </section>
  )
}

/** Choose the one runner played in this campaign. */
function PickRunner({ campaign, inline = false }: { campaign: Campaign; inline?: boolean }) {
  const characters = useLiveQuery(async () =>
    (await db.characters.orderBy('name').toArray()).flatMap((raw): Character[] => {
      const parsed = CharacterSchema.safeParse(migrateCharacter(raw))
      return parsed.success && parsed.data.mode === 'free' && !parsed.data.conflictOf ? [parsed.data] : []
    }),
  )
  const several = campaign.characterIds.length > 1
  const body = (
    <>
      <p className="mb-2 text-sm text-muted">
        {several
          ? 'You have more than one runner in this campaign. You play one at a time now: pick it, and the others step out.'
          : campaign.characterIds.length === 1
            ? 'Play another runner here? The current one steps out; its logs stay on it.'
            : 'Pick the runner you play in this campaign. The GM and the team see it live and read-only.'}
      </p>
      {characters && characters.length === 0 && (
        <p className="text-sm">
          No finished runners on this device yet.{' '}
          <Link to="/" className="text-accent hover:underline">
            Make or import one
          </Link>
          .
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {(characters ?? []).map((c) => (
          <button
            key={c.id}
            className={`btn ${campaign.characterIds.includes(c.id) ? 'border-accent text-accent' : ''}`}
            onClick={() => void setShared(campaign.id, c.id, true)}
            disabled={campaign.closed || (campaign.characterIds.length === 1 && campaign.characterIds[0] === c.id)}
          >
            <Portrait src={c.portrait} metatype={c.metatype} className="size-6" /> {c.name}
          </button>
        ))}
      </div>
    </>
  )
  if (inline) return body
  return (
    <section className="card p-4">
      <h2 className="mb-1 font-display text-xl">{several ? 'Which runner do you play here?' : 'Your runner'}</h2>
      {body}
    </section>
  )
}

function LeaveCampaign({ campaign }: { campaign: Campaign }) {
  const navigate = useNavigate()
  return (
    <div className="flex justify-end">
      <button
        className="btn text-xs text-muted hover:text-danger"
        onClick={() => {
          if (
            campaign.closed ||
            confirm(`Leave “${campaign.name}”? Your runner stops being shared. Its logs stay on the runner.`)
          )
            void leaveCampaign(campaign.id).then(async () => {
              if (campaign.closed) await db.campaigns.delete(campaign.id)
              navigate('/')
            })
        }}
      >
        <LogOut className="size-3.5" /> {campaign.closed ? 'Remove from this device' : 'Leave the campaign'}
      </button>
    </div>
  )
}
