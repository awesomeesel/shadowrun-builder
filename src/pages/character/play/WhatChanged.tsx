import { History, Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import type { Character } from '../../../model/character'
import { changesSinceLastSession, describeChange, hasChanges, type Change } from '../../../rules/sr6/changes'

const SHOWN = 8

/**
 * What changed since the last session ended: money and karma, Heat and
 * damage, ratings, and what was bought, learned or lost. `compact` for the
 * GM's runner cards.
 */
export function WhatChanged({ character, compact = false }: { character: Character; compact?: boolean }) {
  const [all, setAll] = useState(false)
  const result = changesSinceLastSession(character)
  if (!result) return null
  const { since, changes } = result
  const title = since.title || 'the last session'
  const when = new Date(since.endedAt).toLocaleDateString()

  if (!hasChanges(changes)) {
    return compact ? null : (
      <p className="flex items-center gap-2 text-sm text-muted">
        <History className="size-4" /> Nothing has changed since {title} ({when}).
      </p>
    )
  }

  const lines: { kind: 'up' | 'down' | 'add' | 'remove'; text: string }[] = [
    ...[...changes.money, ...changes.standing, ...changes.ratings].map((c) => ({
      kind: goodDirection(c) ? ('up' as const) : ('down' as const),
      text: describeChange(c),
    })),
    ...changes.added.map((text) => ({ kind: 'add' as const, text })),
    ...changes.removed.map((text) => ({ kind: 'remove' as const, text })),
  ]
  const visible = all ? lines : lines.slice(0, SHOWN)

  return (
    <div className={compact ? 'text-xs' : 'text-sm'}>
      <h3
        className={`mb-1.5 flex items-center gap-1.5 tracking-wider text-muted uppercase ${compact ? 'text-[10px]' : 'text-xs'}`}
      >
        <History className="size-3.5" /> Since {title} · {when}
      </h3>
      <ul className={`grid gap-0.5 ${compact ? '' : 'sm:grid-cols-2 sm:gap-x-6'}`}>
        {visible.map((l, i) => (
          <li key={i} className="flex items-start gap-1.5">
            {l.kind === 'add' ? (
              <Plus className="mt-0.5 size-3.5 shrink-0 text-accent" />
            ) : l.kind === 'remove' ? (
              <Minus className="mt-0.5 size-3.5 shrink-0 text-danger" />
            ) : (
              <span className={`mt-0.5 w-3.5 shrink-0 text-center ${l.kind === 'up' ? 'text-accent' : 'text-amber'}`}>
                {l.kind === 'up' ? '▲' : '▼'}
              </span>
            )}
            <span className={`min-w-0 ${l.kind === 'remove' ? 'text-muted line-through' : ''}`}>{l.text}</span>
          </li>
        ))}
      </ul>
      {lines.length > SHOWN && (
        <button className="mt-1 text-xs text-accent hover:underline" onClick={() => setAll(!all)}>
          {all ? 'Show less' : `Show all ${lines.length} changes`}
        </button>
      )}
    </div>
  )
}

/** Whether a change is good news for the runner (more money, less Heat or damage). */
function goodDirection(c: Change): boolean {
  const lowerIsBetter = ['Heat', 'Physical damage', 'Stun damage'].includes(c.label)
  return lowerIsBetter ? c.to < c.from : c.to > c.from
}
