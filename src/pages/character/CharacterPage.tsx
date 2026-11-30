import { RulesButton } from '../../components/RulesPanel'
import { SyncNotice } from '../../components/SyncNotice'
import { ConflictCopy } from './ConflictCopy'
import { ArrowLeft, Download, Radio, ListChecks, Pencil, ScrollText, TrendingUp, Wand2 } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef } from 'react'
import { db } from '../../db/db'
import { Link, NavLink, Outlet, useParams } from 'react-router'
import { Portrait } from '../../components/art'
import { GmInbox } from '../../share/GmInbox'
import { MentionProvider } from '../../notes/scope'
import { runnerRegister } from '../../notes/registers'
import { ShareButton } from '../../share/ShareDialog'
import { CloudButton } from '../../components/CloudSync'
import { METATYPE_COLORS } from '../../components/metatypeColors'
import { METATYPES } from '../../rules/sr6/metatypes'
import { useCharacterDraft, type SaveState } from '../../hooks/useCharacterDraft'
import { downloadText } from '../../lib/download'
import type { Character } from '../../model/character'
import { characterFileName, serializeCharacter } from '../../model/fileFormat'

export type Update = (change: (draft: Character) => Character) => void

/** Passed to the Sheet and Edit tabs through the router outlet. */
export interface CharacterContext {
  character: Character
  update: Update
}

export function CharacterPage() {
  const { id = '' } = useParams()
  const { character, update, saveState, flush } = useCharacterDraft(id)
  // The campaign this runner plays in, for the tab that leads there.
  const campaigns = useLiveQuery(() => db.campaigns.filter((c) => c.role === 'player' && !c.closed).toArray())
  const header = useRef<HTMLElement>(null)
  const loaded = !!character

  // Sticky bars below the header (like the build budget) need to know how tall it is.
  useEffect(() => {
    const el = header.current
    if (!el) return
    const observer = new ResizeObserver(() =>
      document.documentElement.style.setProperty('--header-h', `${el.offsetHeight}px`),
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [loaded])

  if (character === undefined) return null
  if (character === null) {
    return (
      <div className="p-8 text-center">
        <p className="mb-4">Character not found.</p>
        <Link to="/" className="btn">
          Back to characters
        </Link>
      </div>
    )
  }

  const tab = ({ isActive }: { isActive: boolean }) =>
    `flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-sm transition-colors ${
      isActive ? 'border-accent text-accent' : 'border-transparent text-muted hover:text-fg'
    }`
  const inSession = !!character.play.session
  const register = runnerRegister(character)
  const playingIn = campaigns?.find((c) => c.characterIds.includes(character.id))

  return (
    <div>
      <header ref={header} className="sticky top-0 z-10 border-b border-line bg-bg/90 backdrop-blur-md print:hidden">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 pt-3 sm:px-8">
          <Link to="/" className="text-muted hover:text-fg" aria-label="Back to characters">
            <ArrowLeft className="size-5" />
          </Link>
          <Portrait src={character.portrait} metatype={character.metatype} className="size-10" />
          <div className="mr-auto min-w-0">
            <h1 className="truncate font-display text-xl leading-tight font-semibold">
              {character.name || 'Unnamed runner'}
            </h1>
            <div className="truncate text-xs text-muted">
              <span style={{ color: METATYPE_COLORS[character.metatype] }}>{METATYPES[character.metatype].name}</span>
              {character.concept && ` · ${character.concept}`}
            </div>
          </div>
          <SaveIndicator state={saveState} />
          <CloudButton />
          <ShareButton character={character} />
          <button
            className="btn"
            onClick={() => downloadText(characterFileName(character), serializeCharacter(character))}
            title="Download this character as a file"
          >
            <Download className="size-4" />
            <span className="hidden sm:inline">Export</span>
          </button>
        </div>
        <nav className="no-scrollbar mx-auto mt-1 flex max-w-6xl overflow-x-auto px-4 sm:px-8">
          {character.mode === 'build' && (
            <>
              <NavLink to="wizard" className={tab}>
                <Wand2 className="size-4" /> Wizard
              </NavLink>
              <NavLink to="build" className={tab} title="All build choices on one page">
                <ListChecks className="size-4" /> Build
              </NavLink>
            </>
          )}
          <NavLink to="" end className={tab}>
            <ScrollText className="size-4" /> Sheet
          </NavLink>
          {character.mode !== 'build' && playingIn && (
            <Link to={`/campaign/${playingIn.id}`} className={tab({ isActive: false })} title="Play in the campaign">
              <Radio className="size-4" /> {playingIn.name}
              {inSession && (
                <span className="size-2 animate-pulse rounded-full bg-accent" aria-label="Session running" />
              )}
            </Link>
          )}
          {character.mode !== 'build' && (
            <NavLink to="karma" className={tab} title="Spend karma between runs">
              <TrendingUp className="size-4" /> Karma
              {character.karma.available > 0 && (
                <span className="rounded-full bg-amber/20 px-1.5 text-[10px] text-amber tabular-nums">
                  {character.karma.available}
                </span>
              )}
            </NavLink>
          )}
          <NavLink to="edit" className={tab}>
            <Pencil className="size-4" /> Edit
          </NavLink>
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-8 print:max-w-none print:p-0">
        <SyncNotice characterId={character.id} name={character.name} />
        <ConflictCopy character={character} flush={flush} />
        <MentionProvider sources={register.sources} known={register.known}>
          <GmInbox character={character} update={update} />
          <Outlet context={{ character, update } satisfies CharacterContext} />
        </MentionProvider>
      </main>
      <RulesButton />
    </div>
  )
}

function SaveIndicator({ state }: { state: SaveState }) {
  const label = { saved: 'Saved', pending: 'Saving…', error: 'Save failed' }[state]
  return <span className={`text-xs ${state === 'error' ? 'text-danger' : 'text-muted'}`}>{label}</span>
}
