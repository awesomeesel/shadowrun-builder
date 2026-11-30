import { useLiveQuery } from 'dexie-react-hooks'
import { Check, CirclePlay, Flag } from 'lucide-react'
import { useState } from 'react'
import { noAutofill, noAutofillField } from '../components/noAutofill'
import { db, type Campaign, type SharedSheet } from '../db/db'
import { isLive, publishSession } from '../share/sessionBoard'
import { isFinished } from './jobRules'

/**
 * Tonight's session for the whole campaign: the GM starts it (maybe for one of
 * the jobs), players join it from their campaign page, and the GM ends it.
 * Players can also start one on their own; they show up here either way.
 */
export function GmSessionCard({ campaign, runners }: { campaign: Campaign; runners: SharedSheet[] }) {
  const board = useLiveQuery(async () => (await db.sessionBoards.get(campaign.id)) ?? null, [campaign.id])
  const openJobs = (campaign.jobs ?? []).filter((j) => !isFinished(j))
  const [title, setTitle] = useState('')
  const [jobId, setJobId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [justEnded, setJustEnded] = useState(false)
  const live = isLive(board?.session) ? board.session : null
  const nextTitle = `Session ${(campaign.runs?.length ?? 0) + 1}`

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (e) {
      const text = e instanceof Error ? e.message : String(e)
      setError(
        /permission|insufficient/i.test(text)
          ? 'The server refused: this device isn’t unlocked as the campaign’s GM yet. See the notice above.'
          : text,
      )
    } finally {
      setBusy(false)
    }
  }

  const start = () =>
    run(async () => {
      const job = openJobs.find((j) => j.id === jobId)
      await publishSession(campaign, {
        id: crypto.randomUUID(),
        title: title.trim() || nextTitle,
        ...(job ? { jobId: job.id, jobTitle: job.title } : {}),
        startedAt: new Date().toISOString(),
        endedAt: null,
      })
      setTitle('')
      setJustEnded(false)
    })
  const end = () =>
    run(async () => {
      if (!live) return
      await publishSession(campaign, { ...live, endedAt: new Date().toISOString() })
      setJustEnded(true)
    })

  if (campaign.closed) return null
  const playing = runners.filter((s) => s.character.play.session)
  return (
    <section className={`card p-4 text-sm ${live ? 'border-accent/50' : ''}`}>
      <h2 className="mb-2 flex items-center gap-2 font-display text-xl">
        {live ? (
          <span className="size-2.5 animate-pulse rounded-full bg-accent" />
        ) : (
          <CirclePlay className="size-5 text-accent" />
        )}
        {live ? live.title : 'Tonight’s session'}
        {live?.jobTitle && <span className="text-sm font-normal text-muted">· {live.jobTitle}</span>}
      </h2>
      {live ? (
        <>
          <p className="text-xs text-muted">
            Started {new Date(live.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Players
            join from their campaign page.
          </p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {runners.map((s) => {
              const joined = s.character.play.session?.gmSessionId === live.id
              const own = !!s.character.play.session && !joined
              return (
                <li
                  key={s.id}
                  className={`chip text-xs ${joined ? 'border-accent/50 text-accent' : own ? 'text-amber' : 'text-muted'}`}
                  title={own ? 'Playing a session of their own' : undefined}
                >
                  {joined && <Check className="size-3" />} {s.character.name}
                  {!joined && (own ? ' · own session' : ' · not joined')}
                </li>
              )
            })}
          </ul>
          <button className="btn mt-3" onClick={() => void end()} disabled={busy}>
            <Flag className="size-4" /> End the session
          </button>
        </>
      ) : (
        <>
          {justEnded && (
            <p className="mb-2 text-xs text-accent">
              Ended. Each player ends theirs (damage, Heat and the log); log the night and pay out in the Run log below.
            </p>
          )}
          {playing.length > 0 && (
            <p className="mb-2 text-xs text-muted">
              Playing on their own: {playing.map((s) => s.character.name).join(', ')}.
            </p>
          )}
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-40 flex-1">
              <span className="mb-1 block text-xs text-muted">Name</span>
              <input
                {...noAutofill}
                className="input w-full"
                placeholder={nextTitle}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            {openJobs.length > 0 && (
              <label className="min-w-40 flex-1">
                <span className="mb-1 block text-xs text-muted">Job</span>
                <select
                  {...noAutofillField}
                  className="input w-full"
                  value={jobId}
                  onChange={(e) => setJobId(e.target.value)}
                >
                  <option value="">No particular job</option>
                  {openJobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.title || 'Untitled job'}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button className="btn btn-primary" onClick={() => void start()} disabled={busy}>
              <CirclePlay className="size-4" /> Start the session
            </button>
          </div>
          <p className="mt-2 text-xs text-muted">
            Everyone in the campaign sees it on their campaign page and joins with their runner.
          </p>
        </>
      )}
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
    </section>
  )
}
