import { Clock } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { MentionField } from '../../../notes/MentionField'

/**
 * The session's notes, oldest first like a diary. It opens scrolled to the
 * newest line, and follows along when a line is added from elsewhere (the
 * quick note in the session bar, or "Add the time"), but not while you're
 * scrolled up reading and typing.
 */
export function SessionNotes({
  notes,
  onChange,
  onAddTime,
}: {
  notes: string
  onChange: (notes: string) => void
  onAddTime: () => void
}) {
  const box = useRef<HTMLTextAreaElement>(null)
  // After "Add the time": put the cursor after the new timestamp, ready to type.
  const typeAtEnd = useRef(false)

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    if (typeAtEnd.current) {
      typeAtEnd.current = false
      el.focus()
      el.setSelectionRange(el.value.length, el.value.length)
    } else if (document.activeElement === el) {
      // Typing here: the browser keeps the cursor in view.
      return
    }
    el.scrollTop = el.scrollHeight
  }, [notes])

  return (
    <>
      <MentionField
        inputRef={(el) => (box.current = el as HTMLTextAreaElement | null)}
        className="min-h-64"
        placeholder="Who you met, what you found, who owes you… Write @ before a name to keep track of it."
        value={notes}
        onChange={onChange}
      />
      <button
        className="btn mt-2 text-xs"
        onClick={() => {
          typeAtEnd.current = true
          onAddTime()
        }}
      >
        <Clock className="size-3.5" /> Add the time
      </button>
    </>
  )
}
