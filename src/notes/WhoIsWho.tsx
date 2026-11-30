import { AtSign, Search } from 'lucide-react'
import { useState } from 'react'
import { noAutofill } from '../components/noAutofill'
import { entryLabel, MENTION_CLASS } from './labels'
import { MentionCard } from './MentionField'
import type { RegisterEntry } from './mentions'
import { useMentionScope } from './scope'

/**
 * Everyone and everything written with @ in the notes (and the people the app
 * knows), newest first: tap one for what's been written about them.
 */
export function WhoIsWho({ hint }: { hint?: string }) {
  const { register } = useMentionScope()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<RegisterEntry | null>(null)
  const [all, setAll] = useState(false)
  const mentioned = register.filter((e) => e.mentions.length > 0)
  if (!mentioned.length) return null
  const q = query.trim().toLowerCase()
  const list = (q ? register : mentioned).filter(
    (e) => !q || e.key.includes(q) || e.mentions.some((m) => m.line.toLowerCase().includes(q)),
  )
  const shown = all || q ? list : list.slice(0, 12)

  return (
    <section>
      <h2 className="mb-2 flex items-center gap-2 font-display text-xl">
        <AtSign className="size-5 text-[#ff6b6b]" /> Who’s who
        <span className="text-xs font-normal text-muted">{hint ?? 'everyone and everything written with @'}</span>
      </h2>
      <div className="card p-3">
        <label className="relative mb-2 block">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted" />
          <input
            {...noAutofill}
            type="search"
            className="input w-full pl-8"
            placeholder="Search names and notes…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {shown.map((e) => (
            <li key={e.key}>
              <button
                className="flex w-full items-start gap-2 rounded-lg border border-line bg-bg/40 px-2.5 py-1.5 text-left text-sm hover:border-[#ff6b6b]/40"
                onClick={() => setOpen(e)}
              >
                <span className={`shrink-0 px-0.5 font-semibold ${MENTION_CLASS}`}>@{e.name}</span>
                <span className="min-w-0 flex-1 truncate text-xs text-muted">
                  {e.mentions[0]?.line ?? e.known?.info ?? ''}
                </span>
                <span className="shrink-0 text-[10px] text-muted">{entryLabel(e)}</span>
              </button>
            </li>
          ))}
        </ul>
        {!q && list.length > shown.length && (
          <button className="mt-2 text-xs text-accent hover:underline" onClick={() => setAll(true)}>
            Show all {list.length}
          </button>
        )}
        {q && list.length === 0 && <p className="text-xs text-muted">Nobody by that name in the notes.</p>}
      </div>
      {open && <MentionCard entry={open} onClose={() => setOpen(null)} />}
    </section>
  )
}
