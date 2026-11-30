import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, Users } from 'lucide-react'
import { useState } from 'react'
import { Portrait } from '../../components/art'
import { db } from '../../db/db'
import type { Character } from '../../model/character'
import { ATTRIBUTE_IDS, ATTRIBUTE_LABELS } from '../../rules/sr6/attributes'
import { computeDerived, ownedSkillPools, weaponPool } from '../../rules/sr6/derived'
import { formatInitiative } from '../../rules/sr6/format'
import { METATYPES } from '../../rules/sr6/metatypes'
import { statusLabel } from '../../rules/sr6/statuses'
import { latestSheets } from '../../share/campaigns'

/**
 * The rest of the team in this campaign, live: how hurt they are, statuses,
 * Edge and initiative, and a short read-only sheet. Never their notes, money,
 * contacts or logs.
 */
export function TeamSection({ roomId, mine }: { roomId: string; mine?: string }) {
  const sheets = useLiveQuery(() => db.sharedSheets.where('roomId').equals(roomId).toArray(), [roomId])
  const team = latestSheets(sheets ?? [])
    .map((s) => s.character)
    .filter((c) => c.id !== mine)
    .sort((a, b) => a.name.localeCompare(b.name))
  return (
    <section>
      <h2 className="mb-2 flex items-center gap-2 font-display text-xl">
        <Users className="size-5 text-accent" /> The team
      </h2>
      {team.length === 0 ? (
        <div className="card p-4 text-sm text-muted">
          {sheets === undefined
            ? 'Looking for the rest of the team…'
            : 'Nobody else has joined with a runner yet. They show up here when they do.'}
        </div>
      ) : (
        <ul className="grid gap-2 md:grid-cols-2">
          {team.map((c) => (
            <TeamCard key={c.id} character={c} />
          ))}
        </ul>
      )}
    </section>
  )
}

function TeamCard({ character: c }: { character: Character }) {
  const [open, setOpen] = useState(false)
  const d = computeDerived(c)
  const edge = c.play.edge ?? d.attributes.edge
  const combat = c.play.combat
  return (
    <li className="card p-3 text-sm">
      <div className="flex items-center gap-3">
        <Portrait src={c.portrait} metatype={c.metatype} className="size-10" />
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-lg leading-tight">{c.name}</div>
          <div className="truncate text-xs text-muted">
            {METATYPES[c.metatype].name}
            {c.concept && ` · ${c.concept}`}
            {c.playerName && ` · ${c.playerName}`}
          </div>
        </div>
        <span className={`text-xs ${c.play.session ? 'text-accent' : 'text-muted'}`}>
          {c.play.session ? 'Playing' : 'Not playing'}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs tabular-nums">
        <Track label="Physical" value={c.damage.physical} max={d.physicalMonitor.boxes} />
        <Track label="Stun" value={c.damage.stun} max={d.stunMonitor.boxes} />
        {c.damage.overflow > 0 && <span className="text-danger">Overflow {c.damage.overflow}</span>}
        <span className="text-muted">
          Edge <span className="text-amber">{edge}</span>/{d.attributes.edge}
        </span>
        {combat && (
          <span className="text-muted">
            Initiative <span className="text-fg">{combat.initiative}</span> · round {combat.round}
          </span>
        )}
      </div>
      {c.play.statuses.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {c.play.statuses.map((s) => (
            <span key={s.id} className="chip text-xs text-amber">
              {statusLabel(s)}
              {s.rounds ? ` · ${s.rounds} rd` : ''}
            </span>
          ))}
        </div>
      )}
      <button
        className="mt-2 flex items-center gap-1 text-xs text-muted hover:text-fg"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <ChevronRight className={`size-3.5 transition-transform ${open ? 'rotate-90' : ''}`} /> Short sheet
      </button>
      {open && <ShortSheet character={c} />}
    </li>
  )
}

function Track({ label, value, max }: { label: string; value: number; max: number }) {
  const tone = value >= max ? 'text-danger' : value > max / 2 ? 'text-amber' : 'text-fg'
  return (
    <span className="text-muted">
      {label}{' '}
      <span className={tone}>
        {value}/{max}
      </span>
    </span>
  )
}

/** What a teammate can do: attributes, defenses, best skills, weapons. */
function ShortSheet({ character: c }: { character: Character }) {
  const d = computeDerived(c)
  const skills = ownedSkillPools(c)
    .filter((p) => p.pool !== null)
    .sort((a, b) => (b.pool ?? 0) - (a.pool ?? 0))
    .slice(0, 8)
  return (
    <div className="mt-2 grid gap-2 border-t border-line pt-2 text-xs">
      <div className="flex flex-wrap gap-x-3 gap-y-0.5">
        {ATTRIBUTE_IDS.filter((a) => (a !== 'magic' && a !== 'resonance') || d.attributes[a] > 0).map((a) => (
          <span key={a} className="text-muted">
            {ATTRIBUTE_LABELS[a].short} <span className="text-fg">{d.attributes[a]}</span>
          </span>
        ))}
        <span className="text-muted">
          Ess <span className="text-fg">{d.essence}</span>
        </span>
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-muted">
        <span>
          Initiative <span className="text-fg">{formatInitiative(d.initiative)}</span>
        </span>
        <span>
          Defense Rating <span className="text-fg">{d.defenseRating}</span>
        </span>
        <span>
          Defense <span className="text-fg">{d.pools.defense}</span>
        </span>
        <span>
          Soak <span className="text-fg">{d.pools.physicalDamageResistance}</span>
        </span>
      </div>
      {skills.length > 0 && (
        <div className="text-muted">
          {skills.map((p, i) => (
            <span key={p.skill.id}>
              {i > 0 && ' · '}
              {p.skill.name} <span className="text-fg">{p.pool}</span>
            </span>
          ))}
        </div>
      )}
      {c.weapons.length > 0 && (
        <ul className="grid gap-0.5">
          {c.weapons.map((w) => (
            <li key={w.id} className="flex gap-2">
              <span className="min-w-0 flex-1 truncate">{w.name || 'Weapon'}</span>
              <span className="text-muted">
                {w.damage && `DV ${w.damage} · `}
                {weaponPool(c, w).pool ?? '–'} dice
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
