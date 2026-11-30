import { AtSign, X } from 'lucide-react'
import {
  Fragment,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { noAutofill, noAutofillField } from '../components/noAutofill'
import { findMentions, suggest, typingMention, type RegisterEntry } from './mentions'
import { entryLabel, MENTION_CLASS } from './labels'
import { useMentionScope } from './scope'

/**
 * A note field where @-names stand out in dark red, names are suggested while
 * typing after @, and the names in the note sit as tags underneath; a tag
 * opens what's been written about the name before. Without a register around
 * it, it's a plain field that still colours @-names.
 */
export function MentionField({
  value,
  onChange,
  multiline = true,
  className = '',
  placeholder,
  inputRef,
  onEnter,
  showTags = true,
  ariaLabel,
}: {
  value: string
  onChange: (value: string) => void
  multiline?: boolean
  className?: string
  placeholder?: string
  /** Gets the field element, e.g. to scroll it. */
  inputRef?: (el: HTMLTextAreaElement | HTMLInputElement | null) => void
  /** Single line: Enter (when no suggestion is open). */
  onEnter?: () => void
  showTags?: boolean
  ariaLabel?: string
}) {
  const scope = useMentionScope()
  const names = useMemo(() => scope.register.map((e) => e.name), [scope.register])
  const own = useRef<HTMLTextAreaElement | HTMLInputElement | null>(null)
  const backdrop = useRef<HTMLDivElement>(null)
  const [cursor, setCursor] = useState<number | null>(null)
  const [pick, setPick] = useState(0)
  const [dismissed, setDismissed] = useState<number | null>(null)
  const [card, setCard] = useState<RegisterEntry | null>(null)

  const mentions = useMemo(() => findMentions(value, names), [value, names])
  const typing = cursor === null ? null : typingMention(value, cursor)
  const open = typing && typing.start !== dismissed ? typing : null
  const options = open ? suggest(names, open.query).filter((n) => n.toLowerCase() !== open.query.toLowerCase()) : []
  const showOptions = !!open && options.length > 0

  const setRef = (el: HTMLTextAreaElement | HTMLInputElement | null) => {
    own.current = el
    inputRef?.(el)
  }

  // Keep the coloured copy scrolled with the field.
  const sync = () => {
    const el = own.current
    const b = backdrop.current
    if (el && b) {
      b.scrollTop = el.scrollTop
      b.scrollLeft = el.scrollLeft
    }
  }
  useLayoutEffect(sync)

  const choose = (name: string) => {
    if (!open) return
    const end = cursor ?? value.length
    const next = `${value.slice(0, open.start)}@${name} ${value.slice(end)}`
    const at = open.start + name.length + 2
    onChange(next)
    requestAnimationFrame(() => {
      const el = own.current
      if (!el) return
      el.focus()
      el.setSelectionRange(at, at)
      setCursor(at)
    })
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement | HTMLInputElement>) => {
    if (showOptions) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        setPick((p) => (p + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length)
        return
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault()
        choose(options[Math.min(pick, options.length - 1)])
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setDismissed(open!.start)
        return
      }
    }
    if (!multiline && e.key === 'Enter' && onEnter) {
      e.preventDefault()
      onEnter()
    }
  }

  const common = {
    ref: setRef,
    value,
    placeholder,
    'aria-label': ariaLabel,
    onChange: (e: ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => {
      onChange(e.target.value)
      setCursor(e.target.selectionStart)
      setPick(0)
    },
    onSelect: (e: { currentTarget: HTMLTextAreaElement | HTMLInputElement }) =>
      setCursor(e.currentTarget.selectionStart),
    onBlur: () => setTimeout(() => setCursor(null), 150),
    onKeyDown,
    onScroll: sync,
  }
  // The field's own text is see-through; the copy behind it shows the colours.
  const fieldClass = `input relative w-full !bg-transparent text-transparent caret-[var(--color-fg)] ${className}`

  const tags = [...new Map(mentions.map((m) => [m.name.toLowerCase(), m.name])).values()]

  return (
    <div>
      <div className="relative">
        <div
          ref={backdrop}
          aria-hidden
          className={`input pointer-events-none absolute inset-0 overflow-hidden text-fg ${multiline ? 'break-words whitespace-pre-wrap' : 'whitespace-pre'} ${className}`}
        >
          {colour(value, mentions)}
          {multiline && '\n '}
        </div>
        {multiline ? (
          <textarea {...noAutofillField} {...common} className={fieldClass} />
        ) : (
          <input {...noAutofill} {...common} className={fieldClass} />
        )}
        {showOptions && (
          <ul
            className="absolute top-full left-0 z-30 mt-1 w-64 max-w-full overflow-hidden rounded-lg border border-line bg-surface shadow-xl"
            role="listbox"
          >
            {options.map((name, i) => {
              const entry = scope.register.find((e) => e.name === name)
              return (
                <li key={name}>
                  <button
                    type="button"
                    className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm ${i === pick ? 'bg-accent/15' : 'hover:bg-white/5'}`}
                    onMouseDown={(e) => {
                      e.preventDefault()
                      choose(name)
                    }}
                    role="option"
                    aria-selected={i === pick}
                  >
                    <AtSign className="size-3.5 shrink-0 text-[#ff6b6b]" />
                    <span className="min-w-0 flex-1 truncate">{name}</span>
                    <span className="shrink-0 text-[10px] text-muted">{entryLabel(entry)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      {showTags && tags.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {tags.map((name) => {
            const entry = scope.register.find((e) => e.key === name.toLowerCase())
            return (
              <button
                key={name}
                type="button"
                className={`rounded-full border border-[#ff6b6b]/30 px-2 py-0.5 text-xs ${MENTION_CLASS}`}
                onClick={() => entry && setCard(entry)}
                title={entry ? `${entry.mentions.length} notes about ${name}` : name}
              >
                @{name}
                {entry && entry.mentions.length > 1 && <span className="ml-1 opacity-70">{entry.mentions.length}</span>}
              </button>
            )
          })}
        </div>
      )}
      {card && <MentionCard entry={card} onClose={() => setCard(null)} />}
    </div>
  )
}

/** The text with its @-names wrapped in the mention colour (same letters, so it lines up with the field). */
function colour(text: string, mentions: { start: number; end: number }[]): ReactNode {
  const parts: ReactNode[] = []
  let at = 0
  mentions.forEach((m, i) => {
    if (m.start > at) parts.push(<Fragment key={`t${i}`}>{text.slice(at, m.start)}</Fragment>)
    parts.push(
      <span key={`m${i}`} className={MENTION_CLASS}>
        {text.slice(m.start, m.end)}
      </span>,
    )
    at = m.end
  })
  if (at < text.length) parts.push(<Fragment key="end">{text.slice(at)}</Fragment>)
  return parts
}

/** Everything written about a name: who they are (if the app knows) and the notes they came up in. */
export function MentionCard({ entry, onClose }: { entry: RegisterEntry; onClose: () => void }) {
  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="card flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-b-none sm:rounded-b-xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={entry.name}
      >
        <div className="flex items-start gap-2 border-b border-line p-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl text-[#ff6b6b]">@{entry.name}</h2>
            {entry.known && (
              <p className="text-xs text-muted">
                {entryLabel({ ...entry, mentions: [] })}
                {entry.known.info && ` · ${entry.known.info}`}
              </p>
            )}
          </div>
          <button className="text-muted hover:text-fg" onClick={onClose} aria-label="Close">
            <X className="size-5" />
          </button>
        </div>
        <ul className="grid gap-2 overflow-y-auto p-4 text-sm">
          {entry.mentions.length === 0 && <li className="text-muted">Not mentioned in any notes yet.</li>}
          {entry.mentions.map((m, i) => (
            <li key={i} className="rounded-lg border border-line bg-bg/40 p-2">
              <div className="text-[11px] text-muted">
                {m.where}
                {m.date && ` · ${new Date(m.date).toLocaleDateString()}`}
              </div>
              <p className="whitespace-pre-wrap">{m.line}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  )
}
