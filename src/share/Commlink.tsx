import { useLiveQuery } from 'dexie-react-hooks'
import { Lock, MessagesSquare, Search, Send, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSearchParams } from 'react-router'
import { noAutofillField } from '../components/noAutofill'
import { db, type Campaign, type ChatMessage } from '../db/db'
import { getTransport, latestSheets } from './campaigns'
import { canSee, clearChat, deleteChatMessage, lastRead, markRead, MAX_CHAT_LENGTH, postChat } from './chat'

export type ChatMe =
  | { kind: 'runner'; name: string; characterId: string }
  /** The GM, who can also speak as someone from the cast. */
  | { kind: 'gm' }

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

/**
 * The campaign's chat, styled like a commlink: everyone posts to the team, or
 * whispers to one runner; the GM can speak as Mr. Johnson or anyone else from
 * the cast. Legwork rolls show up here too.
 */
export function CampaignChat({ campaign, me, fill = false }: { campaign: Campaign; me: ChatMe; fill?: boolean }) {
  const messages = useLiveQuery(
    async () => (await db.chatMessages.where('roomId').equals(campaign.id).toArray()).sort(byTime),
    [campaign.id],
  )
  const sheets = useLiveQuery(() => db.sharedSheets.where('roomId').equals(campaign.id).toArray(), [campaign.id])
  const [uid, setUid] = useState('')
  const [text, setText] = useState('')
  const [to, setTo] = useState('')
  const [as, setAs] = useState('gm')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const gm = me.kind === 'gm'

  useEffect(() => {
    void getTransport()
      .then((t) => t.userId())
      .then(setUid)
      .catch(() => {})
  }, [])

  const runners = latestSheets(sheets ?? [])
    .map((s) => s.character)
    .filter((c) => me.kind === 'gm' || c.id !== me.characterId)
  const visible = (messages ?? []).filter((m) =>
    canSee(m, { uid, characterId: me.kind === 'runner' ? me.characterId : undefined, gm }),
  )
  const newest = visible.at(-1)?.createdAt ?? ''

  // Stay at the newest message, and count everything on screen as read.
  useEffect(() => {
    const el = list.current
    if (el) el.scrollTop = el.scrollHeight
    if (newest) markRead(campaign.id, newest)
  }, [newest, campaign.id])

  const send = async () => {
    const body = text.trim()
    if (!body) return
    const cast = campaign.cast?.find((c) => c.id === as)
    const target = runners.find((c) => c.id === to)
    setBusy(true)
    setError('')
    try {
      await postChat(campaign, {
        from:
          me.kind === 'runner'
            ? { kind: 'runner', name: me.name, characterId: me.characterId }
            : cast
              ? { kind: 'npc', name: cast.name }
              : { kind: 'gm', name: 'GM' },
        text: body,
        ...(target ? { to: target.id, toName: target.name } : {}),
      })
      setText('')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={`card flex flex-col overflow-hidden ${fill ? 'h-full' : ''}`}>
      <div className="flex items-center gap-2 border-b border-line bg-bg/60 px-3 py-2">
        <MessagesSquare className="size-4 text-accent" />
        <h2 className="mr-auto font-mono text-xs tracking-widest text-accent uppercase">Commlink · {campaign.name}</h2>
        {gm && visible.length > 0 && (
          <button
            className="text-xs text-muted hover:text-danger"
            onClick={() => {
              if (confirm('Clear the chat for everyone?')) void clearChat(campaign).catch((e) => setError(String(e)))
            }}
          >
            Clear chat
          </button>
        )}
      </div>
      <div
        ref={list}
        className={`grid min-h-32 content-start gap-2 overflow-y-auto p-3 text-sm ${fill ? 'flex-1' : 'max-h-96'}`}
      >
        {visible.length === 0 ? (
          <p className="text-center text-xs text-muted">
            No messages yet. Talk to the team, whisper to one runner{gm ? ', or speak as Mr. Johnson' : ''}.
          </p>
        ) : (
          visible.map((m) => (
            <Bubble
              key={m.id}
              message={m}
              mine={m.author === uid}
              canDelete={m.author === uid || gm}
              onDelete={() => void deleteChatMessage(m).catch((e) => setError(String(e)))}
            />
          ))
        )}
      </div>
      <form
        className="grid gap-2 border-t border-line p-2"
        onSubmit={(e) => {
          e.preventDefault()
          void send()
        }}
      >
        <div className="flex flex-wrap gap-2 text-xs">
          {gm && (
            <select
              {...noAutofillField}
              className="input w-auto py-1 text-xs"
              value={as}
              onChange={(e) => setAs(e.target.value)}
              aria-label="Speak as"
            >
              <option value="gm">As the GM</option>
              {(campaign.cast ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  As {c.name}
                  {c.role ? ` (${c.role})` : ''}
                </option>
              ))}
            </select>
          )}
          <select
            {...noAutofillField}
            className="input w-auto py-1 text-xs"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            aria-label="To"
          >
            <option value="">To the team</option>
            {runners.map((c) => (
              <option key={c.id} value={c.id}>
                Whisper to {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-2">
          <textarea
            {...noAutofillField}
            className="input min-h-10 flex-1 resize-none py-2"
            rows={1}
            maxLength={MAX_CHAT_LENGTH}
            placeholder={to ? 'Only they see this…' : 'Message the team…'}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void send()
              }
            }}
          />
          <button className="btn btn-primary px-3" disabled={busy || !text.trim()} aria-label="Send">
            <Send className="size-4" />
          </button>
        </div>
        {error && <p className="text-xs text-danger">{error}</p>}
      </form>
    </section>
  )
}

function byTime(a: ChatMessage, b: ChatMessage) {
  return a.createdAt.localeCompare(b.createdAt)
}

function Bubble({
  message: m,
  mine,
  canDelete,
  onDelete,
}: {
  message: ChatMessage
  mine: boolean
  canDelete: boolean
  onDelete: () => void
}) {
  if (m.legwork) {
    return (
      <div className="group flex items-start gap-2 rounded-lg border border-accent/30 bg-accent/5 px-3 py-2 text-xs">
        <Search className="mt-0.5 size-3.5 shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <span className="font-semibold">{m.from.name}</span> dug into “{m.legwork.question}” ({m.legwork.method}):{' '}
          <strong className="text-accent">
            {m.legwork.level} {m.legwork.level === 1 ? 'level' : 'levels'}
          </strong>
          {m.text && <span className="text-muted"> · {m.text}</span>}
        </div>
        <span className="text-[10px] text-muted">{time(m.createdAt)}</span>
      </div>
    )
  }
  const tone =
    m.from.kind === 'npc'
      ? 'border-amber/40 bg-amber/10'
      : m.from.kind === 'gm'
        ? 'border-neon/40 bg-neon/10'
        : mine
          ? 'border-accent/40 bg-accent/10'
          : 'border-line bg-bg/60'
  return (
    <div className={`group flex ${mine ? 'justify-end' : ''}`}>
      <div className={`max-w-[85%] rounded-lg border px-3 py-1.5 ${tone}`}>
        <div className="flex items-center gap-2 text-[11px]">
          <span className={`font-semibold ${m.from.kind === 'npc' ? 'text-amber' : ''}`}>{m.from.name}</span>
          {m.to && (
            <span className="flex items-center gap-0.5 text-muted">
              <Lock className="size-3" /> to {m.toName ?? 'one runner'}
            </span>
          )}
          <span className="ml-auto text-muted">{time(m.createdAt)}</span>
          {canDelete && (
            <button
              className="text-muted opacity-0 group-hover:opacity-100 hover:text-danger"
              onClick={onDelete}
              aria-label="Delete message"
              title="Delete"
            >
              {mine ? <X className="size-3" /> : <Trash2 className="size-3" />}
            </button>
          )}
        </div>
        <p className="whitespace-pre-wrap">{m.text}</p>
      </div>
    </div>
  )
}

/**
 * A commlink button at the bottom left, with unread messages counted; it opens
 * the chat in a panel over the page.
 */
export function ChatDock({ campaign, me }: { campaign: Campaign; me: ChatMe }) {
  const [open, setOpen] = useState(false)
  const [params, setParams] = useSearchParams()
  // "?chat=1" (from an incoming call or a missed call) opens the chat right away.
  const wanted = params.get('chat') === '1'
  if (wanted && !open) setOpen(true)
  useEffect(() => {
    if (!wanted) return
    const next = new URLSearchParams(params)
    next.delete('chat')
    setParams(next, { replace: true })
  }, [wanted, params, setParams])
  const [uid, setUid] = useState('')
  const [readAt, setReadAt] = useState(() => lastReadAt(campaign.id))
  const messages = useLiveQuery(() => db.chatMessages.where('roomId').equals(campaign.id).toArray(), [campaign.id])
  useEffect(() => {
    void getTransport()
      .then((t) => t.userId())
      .then(setUid)
      .catch(() => {})
  }, [])

  const unread = open
    ? 0
    : (messages ?? []).filter(
        (m) =>
          m.author !== uid &&
          m.createdAt > readAt &&
          canSee(m, { uid, characterId: me.kind === 'runner' ? me.characterId : undefined, gm: me.kind === 'gm' }),
      ).length
  const close = () => {
    setOpen(false)
    setReadAt(lastReadAt(campaign.id))
  }
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      setReadAt(lastReadAt(campaign.id))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, campaign.id])
  return (
    <>
      <button
        className="fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-full border border-accent/50 bg-surface/90 px-4 py-2 text-sm text-accent shadow-lg backdrop-blur hover:bg-accent/10 print:hidden"
        onClick={() => (open ? close() : setOpen(true))}
        aria-label={`Commlink${unread ? `, ${unread} new` : ''}`}
      >
        <MessagesSquare className="size-4" /> Commlink
        {unread > 0 && (
          <span className="rounded-full bg-accent px-1.5 text-xs font-semibold text-bg tabular-nums">{unread}</span>
        )}
      </button>
      {open &&
        createPortal(
          <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={close}>
            <div
              className="flex h-full w-full max-w-md flex-col bg-bg p-2 shadow-2xl sm:p-3"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-label="Commlink"
            >
              <div className="mb-2 flex justify-end">
                <button className="btn px-2 py-1 text-xs" onClick={close}>
                  <X className="size-4" /> Close
                </button>
              </div>
              <div className="min-h-0 flex-1">
                <CampaignChat campaign={campaign} me={me} fill />
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}

function lastReadAt(roomId: string) {
  return lastRead(roomId)
}
