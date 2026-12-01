import { useLiveQuery } from 'dexie-react-hooks'
import { Lock, MessageSquareText, PhoneIncoming, PhoneOff } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { db, type ChatMessage } from '../db/db'
import { incomingCalls, markMissed } from './calls'
import { getTransport, isSharingConfigured } from './campaigns'
import { lastRead } from './chat'

const SEEN_KEY = 'commlinkCallsSeen'
const SINCE_KEY = 'commlinkCallsSince'

function seenIds(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

function markSeen(id: string) {
  // Keep the list short: only the newest few hundred matter.
  const ids = [...seenIds(), id].slice(-300)
  localStorage.setItem(SEEN_KEY, JSON.stringify(ids))
}

/** From the first time this runs on a device: older whispers never ring. */
function since(): string {
  let at = localStorage.getItem(SINCE_KEY)
  if (!at) {
    at = new Date().toISOString()
    localStorage.setItem(SINCE_KEY, at)
  }
  return at
}

/**
 * When the GM whispers to one of this device's runners (as the GM, or as
 * someone from the cast, like a contact with a tip), a commlink pops up with an
 * incoming call: who's calling, then the message. Only that player sees it.
 * Silent on purpose. Runs on every page.
 */
export function IncomingCall() {
  const [uid, setUid] = useState('')
  const [handled, setHandled] = useState(() => seenIds())
  const [answered, setAnswered] = useState(false)
  const start = useMemo(() => since(), [])

  useEffect(() => {
    if (!isSharingConfigured()) return
    void getTransport()
      .then((t) => t.userId())
      .then(setUid)
      .catch(() => {})
  }, [])

  const calls = useLiveQuery(async () => {
    const campaigns = await db.campaigns.where('role').equals('player').toArray()
    return incomingCalls(await db.chatMessages.toArray(), campaigns, {
      since: start,
      now: Date.now(),
      readAt: (roomId) => lastRead(roomId),
    })
  }, [start])

  const queue = (calls ?? []).filter((c) => c.message.author !== uid && !handled.has(c.message.id))
  const call = queue[0]
  if (!call) return null

  const done = (missed = false) => {
    markSeen(call.message.id)
    if (missed) markMissed(call.message.id)
    setHandled(seenIds())
    setAnswered(false)
  }

  return createPortal(
    <CallScreen
      message={call.message}
      campaignId={call.campaign.id}
      campaignName={call.campaign.name}
      waiting={queue.length - 1}
      answered={answered}
      onAnswer={() => setAnswered(true)}
      onClose={() => done(!answered)}
    />,
    document.body,
  )
}

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter((w) => /^\p{L}/u.test(w))
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('') || '?'
  )
}

function CallScreen({
  message,
  campaignId,
  campaignName,
  waiting,
  answered,
  onAnswer,
  onClose,
}: {
  message: ChatMessage
  campaignId: string
  campaignName: string
  waiting: number
  answered: boolean
  onAnswer: () => void
  onClose: () => void
}) {
  const caller = message.from.kind === 'gm' ? 'Unknown caller' : message.from.name
  const time = new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'Enter' && !answered) onAnswer()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [answered, onAnswer, onClose])

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        className="commlink-device relative w-full max-w-sm overflow-hidden rounded-[2rem] p-1.5"
        role="alertdialog"
        aria-label={`Incoming call from ${caller}`}
      >
        <div className="relative flex min-h-[34rem] flex-col overflow-hidden rounded-[1.6rem] border border-accent/20 px-5 pt-3 pb-4">
          <div className="commlink-sweep pointer-events-none absolute inset-x-0 top-0 h-1/3" aria-hidden />
          {/* A faint circuit pattern behind everything. */}
          <svg className="pointer-events-none absolute inset-0 size-full text-accent opacity-[0.07]" aria-hidden>
            <defs>
              <pattern id="commlink-circuit" width="44" height="44" patternUnits="userSpaceOnUse">
                <path d="M0 22h14l6-6h10M22 0v10l6 6M44 30H30l-4 4v10" fill="none" stroke="currentColor" />
                <circle cx="30" cy="16" r="1.6" fill="currentColor" />
                <circle cx="26" cy="34" r="1.6" fill="currentColor" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#commlink-circuit)" />
          </svg>
          {/* Speaker slit */}
          <div className="relative mx-auto mb-2 h-1.5 w-16 rounded-full bg-white/10" aria-hidden />

          {/* Status bar */}
          <div className="relative flex items-center gap-2 font-mono text-[10px] tracking-widest text-accent/80 uppercase">
            <Lock className="size-3" /> Encrypted · {campaignName}
            <span className="ml-auto flex items-end gap-0.5" aria-hidden>
              {[3, 5, 7, 9].map((h, i) => (
                <span
                  key={h}
                  className="commlink-bar w-1 rounded-sm bg-accent"
                  style={{ height: h, animationDelay: `${i * 0.15}s` }}
                />
              ))}
            </span>
          </div>

          {/* Caller */}
          <div className="relative mt-8 flex flex-1 flex-col items-center text-center">
            <div className="relative grid size-36 place-items-center">
              {!answered &&
                [1, 2, 3].map((n) => (
                  <span
                    key={n}
                    className={`commlink-ring commlink-ring-${n} absolute inset-0 rounded-full border border-accent/60 opacity-30`}
                    aria-hidden
                  />
                ))}
              <div className="relative grid size-28 place-items-center rounded-full border border-accent/50 bg-gradient-to-br from-accent/25 to-neon/20 font-display text-4xl font-semibold text-fg shadow-[0_0_30px_rgb(62_232_181/0.35)]">
                {initials(caller)}
              </div>
            </div>
            <div className="mt-4 font-mono text-[11px] tracking-[0.3em] text-accent uppercase">
              {answered ? `Connected · ${time}` : 'Incoming call'}
            </div>
            <div className="mt-1 font-display text-3xl leading-tight font-semibold">{caller}</div>
            <div className="mt-1 text-xs text-muted">Private · only you see this</div>
          </div>

          {/* Message */}
          {answered && (
            <div className="relative mt-5 rounded-xl border border-accent/25 bg-black/40 p-3 font-mono text-sm leading-relaxed text-fg shadow-inner">
              <p className="commlink-type whitespace-pre-wrap">
                <span className="text-accent">&gt; </span>
                {message.text}
              </p>
            </div>
          )}

          {/* Buttons */}
          <div className="relative mt-6 flex items-center justify-center gap-10">
            {!answered ? (
              <>
                <button
                  className="flex flex-col items-center gap-1.5 text-xs text-muted hover:text-fg"
                  onClick={onClose}
                  aria-label="Ignore"
                >
                  <span className="grid size-14 place-items-center rounded-full bg-danger/90 text-white shadow-[0_0_20px_rgb(255_92_122/0.5)]">
                    <PhoneOff className="size-6" />
                  </span>
                  Ignore
                </button>
                <button
                  className="flex flex-col items-center gap-1.5 text-xs text-muted hover:text-fg"
                  onClick={onAnswer}
                  aria-label="Answer"
                  autoFocus
                >
                  <span className="grid size-14 place-items-center rounded-full bg-accent text-bg shadow-[0_0_24px_rgb(62_232_181/0.6)]">
                    <PhoneIncoming className="size-6" />
                  </span>
                  Answer
                </button>
              </>
            ) : (
              <div className="flex w-full gap-2">
                {/* A plain link: this sits outside the router, on every page. */}
                <a
                  href={`#/campaign/${campaignId}?chat=1`}
                  className="btn flex-1 justify-center text-xs"
                  onClick={onClose}
                  title="The whole conversation is in the commlink"
                >
                  <MessageSquareText className="size-4" /> Open commlink
                </a>
                <button className="btn btn-primary flex-1 justify-center text-xs" onClick={onClose}>
                  <PhoneOff className="size-4" /> Hang up
                </button>
              </div>
            )}
          </div>
          {waiting > 0 && (
            <p className="relative mt-3 text-center text-[11px] text-amber">
              {waiting} more {waiting === 1 ? 'call' : 'calls'} waiting
            </p>
          )}
          {/* Home bar */}
          <div className="relative mx-auto mt-4 h-1 w-24 rounded-full bg-white/20" aria-hidden />
        </div>
      </div>
    </div>
  )
}
