import { Dices, Sparkles, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  describeRun,
  generateRun,
  npcName,
  RUN_KIND_NAMES,
  RUN_SCALES,
  rerollRun,
  rescaleRun,
  runToJob,
  type GeneratedRun,
  type RunPart,
  type RunScale,
} from './generate'
import type { CampaignJob, CastMember } from '../../db/db'

/**
 * Roll up a job: kind, employer, Johnson, the meet, target, place, a twist and
 * the pay. Roll any part again; use it to get an ordinary job to edit.
 */
export function RunGeneratorDialog({
  onUse,
  onClose,
}: {
  onUse: (job: CampaignJob, johnson: CastMember) => void
  onClose: () => void
}) {
  const [scale, setScale] = useState<RunScale>('standard')
  const [kind, setKind] = useState('')
  const [run, setRun] = useState<GeneratedRun>(() => generateRun({ scale: 'standard' }))
  const reroll = (part: RunPart) => setRun((r) => rerollRun(r, part))
  const { title, brief, objectives } = describeRun(run)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="card max-h-[94vh] w-full max-w-2xl overflow-y-auto rounded-b-none p-5 sm:rounded-b-xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Generate a job"
      >
        <div className="mb-3 flex items-center">
          <h2 className="mr-auto flex items-center gap-2 font-display text-xl">
            <Sparkles className="size-5 text-accent" /> Generate a job
          </h2>
          <button className="text-muted hover:text-fg" onClick={onClose} aria-label="Close">
            <X className="size-5" />
          </button>
        </div>

        <div className="grid gap-3 text-sm">
          <div className="flex flex-wrap gap-1.5">
            {RUN_SCALES.map((s) => (
              <button
                key={s.id}
                className={`chip cursor-pointer ${scale === s.id ? 'border-accent bg-accent/15 text-accent' : 'text-muted hover:text-fg'}`}
                onClick={() => {
                  setScale(s.id)
                  setRun((r) => rescaleRun(r, s.id))
                }}
                title={s.hint}
              >
                {s.label}
              </button>
            ))}
            <select
              className="input ml-auto w-auto py-1 text-xs"
              value={kind}
              onChange={(e) => {
                setKind(e.target.value)
                setRun(generateRun({ scale, kind: e.target.value || undefined }))
              }}
              aria-label="Kind of run"
            >
              <option value="">Any kind of run</option>
              {RUN_KIND_NAMES.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-xl border border-line bg-bg/40 p-4">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <div className="font-display text-2xl leading-tight">{title}</div>
                <div className="text-xs text-muted">
                  {run.kind} for {run.employer}
                </div>
              </div>
              <Reroll label="another kind of run" onClick={() => reroll('kind')} />
            </div>

            <div className="mt-3 grid gap-2">
              <Row label="Employer" onReroll={() => reroll('employer')}>
                {run.employer}
              </Row>
              <Row label="Mr. Johnson" onReroll={() => reroll('johnson')}>
                {npcName(run.johnson)}{' '}
                <span className="text-muted">
                  · {run.johnson.look}; {run.johnson.quirk}. {run.haggling}
                </span>
              </Row>
              <Row label="The meet" onReroll={() => reroll('meet')}>
                {run.meet}
              </Row>
              <Row label="Target" onReroll={() => reroll('target')}>
                {run.target}
              </Row>
              <Row label="Where" onReroll={() => reroll('place')}>
                {run.place}
              </Row>
              <Row label="Pay" onReroll={() => reroll('pay')}>
                {run.nuyen.toLocaleString()}¥ and {run.karma} karma each{' '}
                <span className="text-xs text-muted">(CRB p. 243)</span>
              </Row>
              <Row label="Brief" onReroll={() => reroll('variant')}>
                <span className="italic">“{brief}”</span>
                <ul className="mt-1 list-inside list-disc text-muted">
                  {objectives.map((o) => (
                    <li key={o}>{o}</li>
                  ))}
                </ul>
              </Row>
              <Row label="Twist" tone="text-danger" onReroll={() => reroll('twist')}>
                {run.twist}
              </Row>
            </div>
          </div>

          <p className="text-xs text-muted">
            The job is saved hidden from the players, and the Johnson joins the cast. Change anything you like before
            you show it.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              className="btn btn-primary"
              onClick={() => {
                const { job, johnson } = runToJob(run)
                onUse(job, johnson)
              }}
            >
              Use this job
            </button>
            <button className="btn" onClick={() => setRun(generateRun({ scale, kind: kind || undefined }))}>
              <Dices className="size-4" /> Roll a new one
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

export function Reroll({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className="shrink-0 rounded-md p-1 text-muted hover:bg-accent/10 hover:text-accent"
      onClick={onClick}
      aria-label={`Roll ${label} again`}
      title="Roll again"
    >
      <Dices className="size-4" />
    </button>
  )
}

export function Row({
  label,
  tone = 'text-muted',
  onReroll,
  children,
}: {
  label: string
  tone?: string
  onReroll: () => void
  children: ReactNode
}) {
  return (
    <div className="flex items-start gap-2">
      <div className={`w-24 shrink-0 pt-0.5 text-xs tracking-wider uppercase ${tone}`}>{label}</div>
      <div className="min-w-0 flex-1">{children}</div>
      <Reroll label={label.toLowerCase()} onClick={onReroll} />
    </div>
  )
}
