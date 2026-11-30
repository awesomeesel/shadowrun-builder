import { useLiveQuery } from 'dexie-react-hooks'
import { Search, UserPlus, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { entrySummary } from '../books/toCharacter'
import { noAutofill, noAutofillField } from '../components/noAutofill'
import { db } from '../db/db'
import { CharacterSchema, migrateCharacter } from '../model/character'
import { ParticipantSchema, type Encounter, type Participant } from '../model/encounter'
import { IC_TYPES, hostAttributes, isStandardSpread, type HostAttributes } from '../rules/sr6/ic'
import { SPIRIT_TYPES } from '../rules/sr6/companions'
import { addNpcs } from '../rules/sr6/encounter'
import { latestSheets, newestSheet } from '../share/campaigns'
import type { CastMember } from '../db/db'
import { addCastMember, castStatsSummary } from './castStats'
import type { NpcEntry } from '../rules/sr6/npc'
import { Counter } from '../pages/character/play/RollStep'

type Tab = 'cast' | 'books' | 'spirit' | 'runner' | 'custom' | 'matrix'

/** Add enemies from the books, spirits, the runners, or a quick custom enemy. */
export function AddCombatants({
  campaignId,
  participants = [],
  update,
  onClose,
}: {
  campaignId?: string
  /** Who's already in the fight, so a host doesn't launch a second copy of an IC. */
  participants?: Participant[]
  update: (change: (e: Encounter) => Encounter) => void
  onClose: () => void
}) {
  const cast = useLiveQuery(
    async () => (campaignId ? ((await db.campaigns.get(campaignId))?.cast ?? []) : []),
    [campaignId],
  )
  const [picked, setTab] = useState<Tab | null>(null)
  // Start on the campaign's cast when there is one.
  const tab: Tab = picked ?? (cast && cast.length > 0 ? 'cast' : 'books')
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const add = (change: (e: Encounter) => Encounter) => update(change)
  const tabs: [Tab, string][] = [
    ...(cast && cast.length > 0 ? [['cast', 'Cast'] as [Tab, string]] : []),
    ['books', 'From the books'],
    ['spirit', 'Spirit'],
    ['runner', 'Runner'],
    ['custom', 'Quick enemy'],
    ['matrix', 'Matrix (IC)'],
  ]
  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/60 sm:items-center sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex w-full max-w-3xl flex-col overflow-hidden border-line bg-surface sm:max-h-[90vh] sm:rounded-xl sm:border"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Add to the encounter"
      >
        <div className="flex items-center gap-2 border-b border-line p-4">
          <UserPlus className="size-5 text-accent" />
          <h2 className="mr-auto font-display text-xl">Add to the encounter</h2>
          <button className="text-muted hover:text-fg" onClick={onClose} aria-label="Close">
            <X className="size-5" />
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5 border-b border-line px-4 py-2">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              className={`chip cursor-pointer ${tab === id ? 'border-accent bg-accent/15 text-accent' : 'text-muted'}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          {tab === 'books' && <FromBooks add={add} />}
          {tab === 'spirit' && <SpiritForm add={add} />}
          {tab === 'runner' && <RunnerForm add={add} campaignId={campaignId} participants={participants} />}
          {tab === 'custom' && <CustomForm add={add} />}
          {tab === 'cast' && <CastForm add={add} cast={cast ?? []} />}
          {tab === 'matrix' && <HostForm add={add} participants={participants} />}
        </div>
        <div className="flex justify-end border-t border-line p-3">
          <button className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  )
}

type Add = (change: (e: Encounter) => Encounter) => void

function FromBooks({ add }: { add: Add }) {
  const entries = useLiveQuery(() => db.catalog.where('kind').equals('npc').toArray())
  const [query, setQuery] = useState('')
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [added, setAdded] = useState<string[]>([])
  const groups = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const list = (entries ?? []).filter(
      (e) => !needle || `${e.name} ${e.category}`.toLowerCase().includes(needle),
    ) as (NpcEntry & { id: string })[]
    const byCategory = new Map<string, (NpcEntry & { id: string })[]>()
    for (const e of list) byCategory.set(e.category || 'Other', [...(byCategory.get(e.category || 'Other') ?? []), e])
    return [...byCategory.entries()]
  }, [entries, query])

  if (entries && entries.length === 0) {
    return (
      <p className="text-sm text-muted">
        No stat blocks yet. Add your rulebook PDFs in the{' '}
        <Link to="/library" className="text-accent hover:underline">
          Library
        </Link>{' '}
        and grunts, critters and contacts show up here.
      </p>
    )
  }
  return (
    <div>
      <label className="relative mb-3 block">
        <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted" />
        <input
          {...noAutofill}
          className="input w-full pl-8"
          placeholder="Search: Lone Star, ganger, ghoul, Professional Rating 3…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
        />
      </label>
      {groups.map(([category, list]) => (
        <section key={category} className="mb-4">
          <h3 className="mb-1.5 text-xs tracking-wider text-muted uppercase">{category}</h3>
          <ul className="grid gap-1.5">
            {list.map((e) => {
              const count = counts[e.id] ?? 1
              return (
                <li
                  key={e.id}
                  className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-bg/40 px-2.5 py-1.5 text-sm"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate">{e.name}</div>
                    <div className="truncate text-xs text-muted">{entrySummary(e)}</div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      className="btn size-7 p-0"
                      onClick={() => setCounts({ ...counts, [e.id]: Math.max(1, count - 1) })}
                      aria-label="Fewer"
                    >
                      −
                    </button>
                    <span className="w-6 text-center tabular-nums">{count}</span>
                    <button
                      className="btn size-7 p-0"
                      onClick={() => setCounts({ ...counts, [e.id]: count + 1 })}
                      aria-label="More"
                    >
                      +
                    </button>
                  </div>
                  <button
                    className="btn btn-primary px-2.5 py-1 text-xs"
                    onClick={() => {
                      add((enc) => addNpcs(enc, e, count))
                      setAdded([...added, `${count} × ${e.name}`])
                    }}
                  >
                    Add
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {added.length > 0 && <p className="text-xs text-accent">Added: {added.join(', ')}</p>}
    </div>
  )
}

function SpiritForm({ add }: { add: Add }) {
  const [type, setType] = useState('fire')
  const [force, setForce] = useState(4)
  const [count, setCount] = useState(1)
  const [done, setDone] = useState('')
  const name = `${SPIRIT_TYPES[type as keyof typeof SPIRIT_TYPES].name} spirit (Force ${force})`
  return (
    <div className="grid gap-4 text-sm">
      <div className="flex flex-wrap items-end gap-5">
        <label>
          <div className="mb-1 text-xs text-muted">Type</div>
          <select {...noAutofillField} className="input" value={type} onChange={(e) => setType(e.target.value)}>
            {Object.entries(SPIRIT_TYPES).map(([id, s]) => (
              <option key={id} value={id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <Counter label="Force" value={force} min={1} max={12} onChange={setForce} />
        <Counter label="How many" value={count} min={1} max={10} onChange={setCount} />
      </div>
      <button
        className="btn btn-primary justify-self-start"
        onClick={() => {
          add((enc) => ({
            ...enc,
            participants: [
              ...enc.participants,
              ...Array.from({ length: count }, (_, i) =>
                ParticipantSchema.parse({
                  kind: 'spirit',
                  name: count > 1 ? `${name} ${i + 1}` : name,
                  spirit: { type, force },
                }),
              ),
            ],
          }))
          setDone(`Added ${count} × ${name}.`)
        }}
      >
        Add {count > 1 ? `${count} spirits` : 'spirit'}
      </button>
      {done && <p className="text-xs text-accent">{done}</p>}
    </div>
  )
}

function RunnerForm({ add, campaignId, participants }: { add: Add; campaignId?: string; participants: Participant[] }) {
  const characters = useLiveQuery(async () =>
    (await db.characters.toArray()).flatMap((raw) => {
      const parsed = CharacterSchema.safeParse(migrateCharacter(raw))
      return parsed.success && parsed.data.mode === 'free' ? [parsed.data] : []
    }),
  )
  // This campaign's runners first, then any others shared with this device.
  const shared = useLiveQuery(async () => {
    // Not teammates from campaigns this device only plays in.
    const playing = new Set((await db.campaigns.where('role').equals('player').primaryKeys()) as string[])
    const all = (await db.sharedSheets.toArray()).filter((s) => !playing.has(s.roomId))
    const own = all.filter((s) => s.roomId === campaignId)
    // Runners already in the fight, by character: also when their card links an older copy of the sheet.
    const inFight = new Set(
      participants.flatMap((p) =>
        p.characterId?.startsWith('shared:')
          ? [newestSheet(all, p.characterId.slice('shared:'.length))?.character.id ?? '']
          : [],
      ),
    )
    return (own.length ? latestSheets(own) : latestSheets(all)).map((s) => ({
      ...s,
      inFight: inFight.has(s.character.id),
    }))
  }, [campaignId, participants])
  const [name, setName] = useState('')
  const [done, setDone] = useState<string[]>([])
  const addRunner = (runnerName: string, characterId?: string) => {
    add((enc) => ({
      ...enc,
      participants: [...enc.participants, ParticipantSchema.parse({ kind: 'runner', name: runnerName, characterId })],
    }))
    setDone([...done, runnerName])
  }
  return (
    <div className="grid gap-4 text-sm">
      <p className="text-muted">
        Players roll their own initiative and tell you the total; type it on their card. Shared runners and runners
        saved on this device bring their Defense Rating, damage tracks and weapons along.
      </p>
      {shared && shared.length > 0 && (
        <div>
          <div className="mb-1 text-xs text-muted">Shared by players (live damage and Edge)</div>
          <div className="flex flex-wrap gap-1.5">
            {shared.map((s) =>
              s.inFight ? (
                <span key={s.id} className="chip text-muted" title="Already in this fight">
                  ✓ {s.character.name}
                </span>
              ) : (
                <button
                  key={s.id}
                  className="chip cursor-pointer border-accent/40 hover:border-accent"
                  onClick={() => addRunner(s.character.name, `shared:${s.id}`)}
                >
                  + {s.character.name}
                </button>
              ),
            )}
          </div>
        </div>
      )}
      {characters && characters.length > 0 && (
        <div>
          <div className="mb-1 text-xs text-muted">From this device</div>
          <div className="flex flex-wrap gap-1.5">
            {characters.map((c) => (
              <button
                key={c.id}
                className="chip cursor-pointer hover:border-accent/60"
                onClick={() => addRunner(c.name, c.id)}
              >
                + {c.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <div>
        <div className="mb-1 text-xs text-muted">Or just a name</div>
        <div className="flex gap-2">
          <input
            {...noAutofill}
            className="input min-w-0 flex-1"
            placeholder="Runner's name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button
            className="btn btn-primary"
            disabled={!name.trim()}
            onClick={() => {
              addRunner(name.trim())
              setName('')
            }}
          >
            Add
          </button>
        </div>
      </div>
      {done.length > 0 && <p className="text-xs text-accent">Added: {done.join(', ')}</p>}
    </div>
  )
}

function CustomForm({ add }: { add: Add }) {
  const [name, setName] = useState('Thug')
  const [stats, setStats] = useState({ initiativeScore: 6, initiativeDice: 1, defenseRating: 4, monitor: 10, pool: 7 })
  const [count, setCount] = useState(1)
  const [done, setDone] = useState('')
  const set = (key: keyof typeof stats) => (value: number) => setStats({ ...stats, [key]: value })
  return (
    <div className="grid gap-4 text-sm">
      <label className="block">
        <div className="mb-1 text-xs text-muted">Name</div>
        <input {...noAutofill} className="input w-full" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="flex flex-wrap gap-5">
        <Counter
          label="Initiative score"
          value={stats.initiativeScore}
          min={1}
          max={30}
          onChange={set('initiativeScore')}
        />
        <Counter
          label="Initiative dice"
          value={stats.initiativeDice}
          min={1}
          max={5}
          onChange={set('initiativeDice')}
        />
        <Counter label="Defense Rating" value={stats.defenseRating} min={0} max={30} onChange={set('defenseRating')} />
        <Counter label="Damage boxes" value={stats.monitor} min={1} max={30} onChange={set('monitor')} />
        <Counter label="Attack dice" value={stats.pool} min={0} max={40} onChange={set('pool')} />
        <Counter label="How many" value={count} min={1} max={20} onChange={setCount} />
      </div>
      <button
        className="btn btn-primary justify-self-start"
        disabled={!name.trim()}
        onClick={() => {
          const group = count > 1 ? name.trim() : ''
          add((enc) => ({
            ...enc,
            participants: [
              ...enc.participants,
              ...Array.from({ length: count }, (_, i) =>
                ParticipantSchema.parse({
                  kind: 'custom',
                  name: count > 1 ? `${name.trim()} ${i + 1}` : name.trim(),
                  group,
                  custom: stats,
                }),
              ),
            ],
          }))
          setDone(`Added ${count} × ${name.trim()}.`)
        }}
      >
        Add
      </button>
      {done && <p className="text-xs text-accent">{done}</p>}
    </div>
  )
}

/** The campaign's recurring people, under their own names and with their notes. */
function CastForm({ add, cast }: { add: Add; cast: CastMember[] }) {
  const [added, setAdded] = useState<string[]>([])
  const order = { enemy: 0, neutral: 1, ally: 2 }
  const sorted = [...cast].sort((a, b) => order[a.attitude] - order[b.attitude] || a.name.localeCompare(b.name))
  return (
    <div className="grid gap-2 text-sm">
      <ul className="grid gap-1.5">
        {sorted.map((m) => {
          const fights = !!(m.npc || m.custom)
          return (
            <li key={m.id} className="flex items-center gap-2 rounded-lg border border-line bg-bg/40 px-2.5 py-1.5">
              <div className="min-w-0 flex-1">
                <div className="truncate">
                  {m.name}{' '}
                  <span
                    className={`text-xs ${m.attitude === 'enemy' ? 'text-danger' : m.attitude === 'ally' ? 'text-accent' : 'text-muted'}`}
                  >
                    {m.role || m.attitude}
                  </span>
                </div>
                <div className="truncate text-xs text-muted">{castStatsSummary(m)}</div>
              </div>
              <button
                className="btn btn-primary px-2.5 py-1 text-xs"
                disabled={!fights}
                title={fights ? undefined : 'Give them stats on the campaign page first'}
                onClick={() => {
                  add((enc) => addCastMember(enc, m))
                  setAdded([...added, m.name])
                }}
              >
                Add
              </button>
            </li>
          )
        })}
      </ul>
      <p className="text-xs text-muted">Add or edit people under Cast on the campaign page.</p>
      {added.length > 0 && <p className="text-xs text-accent">Added: {added.join(', ')}</p>}
    </div>
  )
}

/**
 * A host and the IC it launches (p. 185–187). Every IC shares the host's
 * numbers. A host launches one IC per combat round, so add them as it does.
 */
function HostForm({ add, participants }: { add: Add; participants: Participant[] }) {
  const [hostName, setHostName] = useState('Security host')
  const [rating, setRating] = useState(4)
  const [attrs, setAttrs] = useState<HostAttributes>(hostAttributes(4))
  const [picked, setPicked] = useState<string[]>([])
  const [done, setDone] = useState('')
  // IC this host already has running in the fight: one copy of each type at most.
  const running = participants.filter((p) => p.kind === 'ic' && p.ic?.hostName === hostName && !p.out)
  const runningTypes = new Set(running.map((p) => p.ic!.type))
  const room = Math.max(0, rating - running.length)
  const setAttr = (key: keyof HostAttributes) => (value: number) => setAttrs({ ...attrs, [key]: value })

  return (
    <div className="grid gap-4 text-sm">
      <div className="flex flex-wrap items-end gap-4">
        <label className="min-w-0 flex-1 basis-48">
          <div className="mb-1 text-xs text-muted">Host</div>
          <input
            {...noAutofill}
            className="input w-full"
            value={hostName}
            onChange={(e) => setHostName(e.target.value)}
          />
        </label>
        <Counter
          label="Host rating"
          value={rating}
          min={1}
          max={12}
          onChange={(r) => {
            setRating(r)
            setAttrs(hostAttributes(r))
          }}
        />
      </div>
      <div className="flex flex-wrap gap-4">
        <Counter label="Attack" value={attrs.attack} min={1} max={15} onChange={setAttr('attack')} />
        <Counter label="Sleaze" value={attrs.sleaze} min={1} max={15} onChange={setAttr('sleaze')} />
        <Counter
          label="Data Processing"
          value={attrs.dataProcessing}
          min={1}
          max={15}
          onChange={setAttr('dataProcessing')}
        />
        <Counter label="Firewall" value={attrs.firewall} min={1} max={15} onChange={setAttr('firewall')} />
      </div>
      <p className={`text-xs ${isStandardSpread(rating, attrs) ? 'text-muted' : 'text-amber'}`}>
        {isStandardSpread(rating, attrs)
          ? `Usual spread: ${rating}, ${rating + 1}, ${rating + 2} and ${rating + 3} in any order (p. 185). Defense Rating ${attrs.dataProcessing + attrs.firewall}, IC rolls and Attack Rating ${rating * 2}.`
          : `Hosts usually have ${rating}, ${rating + 1}, ${rating + 2} and ${rating + 3} in some order (p. 185).`}
      </p>
      <div>
        <div className="mb-1 text-xs text-muted">
          IC to launch ({running.length} running, room for {room} more; one of each type)
        </div>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {IC_TYPES.map((t) => {
            const on = picked.includes(t.id)
            const disabled = runningTypes.has(t.id) || (!on && picked.length >= room)
            return (
              <label
                key={t.id}
                className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 ${on ? 'border-accent/60' : 'border-line'} ${disabled ? 'opacity-50' : ''}`}
                title={t.effect}
              >
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={on}
                  disabled={disabled}
                  onChange={(e) => setPicked(e.target.checked ? [...picked, t.id] : picked.filter((id) => id !== t.id))}
                />
                <span className="min-w-0">
                  <span className="font-semibold">{t.name}</span>
                  {runningTypes.has(t.id) && <span className="text-xs text-muted"> · running</span>}
                  <span className="block text-xs text-muted">
                    {t.defense ? `Defend: ${t.defense}. ` : ''}
                    {t.effect}
                  </span>
                </span>
              </label>
            )
          })}
        </div>
      </div>
      <p className="text-xs text-muted">
        A host launches one IC per combat round, at the start of its turn (p. 185); add them as it does.
      </p>
      <button
        className="btn btn-primary justify-self-start"
        disabled={picked.length === 0 || !hostName.trim()}
        onClick={() => {
          const host = hostName.trim()
          add((enc) => ({
            ...enc,
            participants: [
              ...enc.participants,
              ...picked.map((type) =>
                ParticipantSchema.parse({
                  kind: 'ic',
                  name: `${IC_TYPES.find((t) => t.id === type)!.name}${type === 'black' ? '' : ' IC'}`,
                  group: '',
                  ic: { type, hostName: host, hostRating: rating, ...attrs },
                }),
              ),
            ],
          }))
          setDone(`Launched ${picked.map((id) => IC_TYPES.find((t) => t.id === id)!.name).join(', ')} on ${host}.`)
          setPicked([])
        }}
      >
        Launch IC
      </button>
      {done && <p className="text-xs text-accent">{done}</p>}
    </div>
  )
}
