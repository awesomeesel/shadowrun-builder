import { useLiveQuery } from 'dexie-react-hooks'
import { Dices, UserPlus, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { entrySummary } from '../../books/toCharacter'
import { db, type CastMember } from '../../db/db'
import type { NpcEntry } from '../../rules/sr6/npc'
import { castStatsSummary } from '../castStats'
import { gruntTemplates } from '../samples'
import { generateNpc, npcName, npcToCast, rerollNpc, type GeneratedNpc } from './generate'
import { Row } from './RunGenerator'
import { ARCHETYPES } from './tables'

const ATTITUDES: { id: CastMember['attitude']; label: string; tone: string }[] = [
  { id: 'ally', label: 'Ally', tone: 'text-accent' },
  { id: 'neutral', label: 'Neutral', tone: 'text-fg' },
  { id: 'enemy', label: 'Enemy', tone: 'text-danger' },
]

type Stats = 'none' | 'quick' | 'book'

/** Make someone on the spot: a name, a look, a quirk, what they want, and stats if they might fight. */
export function QuickNpcDialog({ onAdd, onClose }: { onAdd: (member: CastMember) => void; onClose: () => void }) {
  const [role, setRole] = useState('')
  const [npc, setNpc] = useState<GeneratedNpc>(() => generateNpc())
  const [stats, setStats] = useState<Stats>(npc.attitude === 'enemy' ? 'quick' : 'none')
  const entries = useLiveQuery(() => db.catalog.where('kind').equals('npc').toArray()) as NpcEntry[] | undefined
  const book: NpcEntry | undefined = gruntTemplates(entries ?? [], npc.rating)[0]
  const member = npcToCast(npc, stats, book)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const roll = (r = role) => {
    const next = generateNpc(Math.random, r || undefined)
    setNpc(next)
    setStats(next.attitude === 'enemy' ? 'quick' : 'none')
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="card max-h-[94vh] w-full max-w-xl overflow-y-auto rounded-b-none p-5 sm:rounded-b-xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Quick NPC"
      >
        <div className="mb-3 flex items-center">
          <h2 className="mr-auto flex items-center gap-2 font-display text-xl">
            <UserPlus className="size-5 text-accent" /> Quick NPC
          </h2>
          <button className="text-muted hover:text-fg" onClick={onClose} aria-label="Close">
            <X className="size-5" />
          </button>
        </div>
        <div className="grid gap-3 text-sm">
          <select
            className="input w-full"
            value={role}
            onChange={(e) => {
              setRole(e.target.value)
              roll(e.target.value)
            }}
            aria-label="Who"
          >
            <option value="">Anyone</option>
            {ARCHETYPES.map((a) => (
              <option key={a.role} value={a.role}>
                {a.role}
              </option>
            ))}
          </select>

          <div className="rounded-xl border border-line bg-bg/40 p-4">
            <div className="mb-3 flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <div className="font-display text-2xl leading-tight">{npcName(npc)}</div>
                <div className="text-xs text-muted">{npc.role}</div>
              </div>
            </div>
            <div className="grid gap-2">
              <Row label="Name" onReroll={() => setNpc(rerollNpc(npc, 'name'))}>
                {npc.first} {npc.last}
              </Row>
              <Row label="Street name" onReroll={() => setNpc(rerollNpc(npc, 'street'))}>
                {npc.street}
              </Row>
              <Row label="Looks" onReroll={() => setNpc(rerollNpc(npc, 'look'))}>
                {npc.look}
              </Row>
              <Row label="Quirk" onReroll={() => setNpc(rerollNpc(npc, 'quirk'))}>
                {npc.quirk}
              </Row>
              <Row label="Wants" onReroll={() => setNpc(rerollNpc(npc, 'want'))}>
                {npc.want}
              </Row>
            </div>
          </div>

          <div>
            <div className="mb-1 text-xs text-muted">Towards the runners</div>
            <div className="flex gap-1.5">
              {ATTITUDES.map((a) => (
                <button
                  key={a.id}
                  className={`chip cursor-pointer ${npc.attitude === a.id ? `border-current bg-bg ${a.tone}` : 'text-muted'}`}
                  onClick={() => setNpc({ ...npc, attitude: a.id })}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1 text-xs text-muted">
              Stats, if they might fight · Professional Rating
              <select
                className="input ml-2 inline-block w-auto py-0.5 text-xs"
                value={npc.rating}
                onChange={(e) => setNpc({ ...npc, rating: Number(e.target.value) })}
                aria-label="Professional Rating"
              >
                {[0, 1, 2, 3, 4, 5, 6].map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['none', 'None'],
                  ['quick', 'Rough numbers'],
                  ['book', book ? `Book: ${book.name}` : 'Book (add your rulebooks)'],
                ] as [Stats, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  className={`chip cursor-pointer ${stats === id ? 'border-accent bg-accent/15 text-accent' : 'text-muted'}`}
                  onClick={() => setStats(id)}
                  disabled={id === 'book' && !book}
                >
                  {label}
                </button>
              ))}
            </div>
            {stats !== 'none' && (
              <p className="mt-1.5 text-xs text-muted">
                {stats === 'book' && book ? `${entrySummary(book)} · ` : ''}
                {castStatsSummary(member)}
                {stats === 'quick' && ` · our own rough numbers for Professional Rating ${npc.rating}`}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary" onClick={() => onAdd(member)}>
              <UserPlus className="size-4" /> Add to the cast
            </button>
            <button className="btn" onClick={() => roll()}>
              <Dices className="size-4" /> Someone else
            </button>
            <button className="btn ml-auto" onClick={onClose}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
