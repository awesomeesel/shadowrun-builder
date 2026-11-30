import { useLiveQuery } from 'dexie-react-hooks'
import { Eye, EyeOff, Plus, Search, X } from 'lucide-react'
import { noAutofill } from '../components/noAutofill'
import { db, type CampaignJob, type LegworkTopic } from '../db/db'
import { LEGWORK_LEVELS, revealedLevel, revealUpTo } from '../rules/sr6/legwork'
import { newTier, newTopic } from './jobRules'

/** In the job dialog: the questions the runners can dig into, and what they learn at each level. */
export function LegworkEditor({ topics, onChange }: { topics: LegworkTopic[]; onChange: (t: LegworkTopic[]) => void }) {
  const set = (id: string, change: (t: LegworkTopic) => LegworkTopic) =>
    onChange(topics.map((t) => (t.id === id ? change(t) : t)))
  return (
    <div>
      <div className="mb-1 flex items-center gap-2 text-xs text-muted">
        <Search className="size-3.5" /> Legwork: what there is to find, by hits (1 is common knowledge, 10 deep secrets;
        CRB p. 50)
      </div>
      <div className="grid gap-2">
        {topics.map((topic) => (
          <div key={topic.id} className="rounded-lg border border-line bg-bg/40 p-2">
            <div className="flex gap-2">
              <input
                {...noAutofill}
                className="input min-w-0 flex-1 py-1"
                placeholder="Who guards the warehouse?"
                value={topic.question}
                onChange={(e) => set(topic.id, (t) => ({ ...t, question: e.target.value }))}
              />
              <button
                type="button"
                className="text-muted hover:text-danger"
                onClick={() => onChange(topics.filter((t) => t.id !== topic.id))}
                aria-label="Remove question"
              >
                <X className="size-4" />
              </button>
            </div>
            <ul className="mt-1.5 grid gap-1">
              {[...topic.tiers]
                .sort((a, b) => a.hits - b.hits)
                .map((tier) => (
                  <li key={tier.id} className="flex items-center gap-2">
                    <select
                      className="input w-16 px-1 py-1 text-xs"
                      value={tier.hits}
                      title={LEGWORK_LEVELS[tier.hits]}
                      onChange={(e) =>
                        set(topic.id, (t) => ({
                          ...t,
                          tiers: t.tiers.map((x) => (x.id === tier.id ? { ...x, hits: Number(e.target.value) } : x)),
                        }))
                      }
                      aria-label="Hits needed"
                    >
                      {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>
                          {n}+
                        </option>
                      ))}
                    </select>
                    <input
                      {...noAutofill}
                      className="input min-w-0 flex-1 py-1 text-xs"
                      placeholder={LEGWORK_LEVELS[tier.hits]}
                      value={tier.text}
                      onChange={(e) =>
                        set(topic.id, (t) => ({
                          ...t,
                          tiers: t.tiers.map((x) => (x.id === tier.id ? { ...x, text: e.target.value } : x)),
                        }))
                      }
                    />
                    <button
                      type="button"
                      className="text-muted hover:text-danger"
                      onClick={() => set(topic.id, (t) => ({ ...t, tiers: t.tiers.filter((x) => x.id !== tier.id) }))}
                      aria-label="Remove level"
                    >
                      <X className="size-3.5" />
                    </button>
                  </li>
                ))}
            </ul>
            <button
              type="button"
              className="mt-1 text-xs text-accent hover:underline"
              onClick={() =>
                set(topic.id, (t) => ({
                  ...t,
                  tiers: [...t.tiers, newTier(Math.min(10, Math.max(0, ...t.tiers.map((x) => x.hits)) + 2))],
                }))
              }
            >
              + Another level
            </button>
          </div>
        ))}
      </div>
      <button type="button" className="btn mt-2 py-1 text-xs" onClick={() => onChange([...topics, newTopic()])}>
        <Plus className="size-3.5" /> Add a question
      </button>
    </div>
  )
}

/**
 * On the job card: each question with its levels (tap to show or hide one for
 * the players), and the players' legwork rolls waiting for an answer.
 */
export function LegworkPanel({ job, onChange }: { job: CampaignJob; onChange: (job: CampaignJob) => void }) {
  const topics = (job.legwork ?? []).filter((t) => t.question.trim() || t.tiers.some((x) => x.text.trim()))
  const rolls = useLiveQuery(
    async () => (await db.chatMessages.toArray()).filter((m) => m.legwork?.jobId === job.id),
    [job.id],
  )
  if (!topics.length) return null
  const setTiers = (topicId: string, change: (tiers: LegworkTopic['tiers']) => LegworkTopic['tiers']) =>
    onChange({
      ...job,
      legwork: (job.legwork ?? []).map((t) => (t.id === topicId ? { ...t, tiers: change(t.tiers) } : t)),
    })
  return (
    <div>
      <div className="mb-1 flex items-center gap-1.5 text-xs text-muted">
        <Search className="size-3.5" /> Legwork · players see only what you show
      </div>
      <ul className="grid gap-2">
        {topics.map((topic) => {
          const shown = revealedLevel(topic.tiers)
          const waiting = (rolls ?? [])
            .filter((m) => m.legwork!.topicId === topic.id && m.legwork!.level > shown)
            .sort((a, b) => b.legwork!.level - a.legwork!.level)
          return (
            <li key={topic.id} className="rounded-lg border border-line bg-bg/40 p-2">
              <div className="text-sm font-semibold">{topic.question || 'Untitled question'}</div>
              {waiting.slice(0, 3).map((m) => (
                <div
                  key={m.id}
                  className="mt-1 flex flex-wrap items-center gap-2 rounded-md border border-accent/40 bg-accent/10 px-2 py-1 text-xs"
                >
                  <span className="min-w-0 flex-1">
                    {m.from.name} got <strong>{m.legwork!.level}</strong> ({m.legwork!.method})
                  </span>
                  <button
                    className="btn px-2 py-0.5 text-xs"
                    onClick={() => setTiers(topic.id, (tiers) => revealUpTo(tiers, m.legwork!.level))}
                  >
                    <Eye className="size-3.5" /> Show up to {m.legwork!.level}
                  </button>
                </div>
              ))}
              <ul className="mt-1 grid gap-0.5">
                {[...topic.tiers]
                  .sort((a, b) => a.hits - b.hits)
                  .map((tier) => (
                    <li key={tier.id}>
                      <button
                        className={`flex w-full items-start gap-2 rounded px-1 py-0.5 text-left text-xs hover:bg-white/5 ${tier.revealed ? '' : 'text-muted'}`}
                        onClick={() =>
                          setTiers(topic.id, (tiers) =>
                            tiers.map((x) => (x.id === tier.id ? { ...x, revealed: !x.revealed } : x)),
                          )
                        }
                        title={tier.revealed ? 'Players see this; tap to hide' : 'Hidden; tap to show the players'}
                      >
                        {tier.revealed ? (
                          <Eye className="mt-0.5 size-3.5 shrink-0 text-accent" />
                        ) : (
                          <EyeOff className="mt-0.5 size-3.5 shrink-0" />
                        )}
                        <span className="w-6 shrink-0 tabular-nums">{tier.hits}+</span>
                        <span>{tier.text || LEGWORK_LEVELS[tier.hits]}</span>
                      </button>
                    </li>
                  ))}
              </ul>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
