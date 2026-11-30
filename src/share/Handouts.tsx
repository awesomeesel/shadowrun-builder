import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, ChevronRight, FileImage, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Section } from '../components/ui'
import { db, type Handout } from '../db/db'
import { timeAgo } from './timeAgo'

/**
 * A handout full screen: the picture as large as it fits, and the text. With
 * `onStep`, arrows at the screen's edges, the arrow keys and a swipe move to
 * the previous or next handout.
 */
export function HandoutViewer({
  handout,
  onClose,
  onStep,
  position,
}: {
  handout: Pick<Handout, 'title' | 'text' | 'image' | 'campaignName' | 'receivedAt'>
  onClose: () => void
  /** Go to the previous (−1) or next (+1) handout. */
  onStep?: (by: -1 | 1) => void
  /** Where this one is in the list, e.g. 2 of 5. */
  position?: { index: number; total: number }
}) {
  const swipe = useRef<number | null>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (onStep && e.key === 'ArrowLeft') {
        e.preventDefault()
        onStep(-1)
      } else if (onStep && e.key === 'ArrowRight') {
        e.preventDefault()
        onStep(1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, onStep])
  const arrow = (by: -1 | 1) =>
    onStep && (
      <button
        className={`absolute top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/10 p-2 text-white backdrop-blur-sm hover:bg-white/25 sm:p-3 ${by < 0 ? 'left-1 sm:left-3' : 'right-1 sm:right-3'}`}
        onClick={(e) => {
          e.stopPropagation()
          onStep(by)
        }}
        aria-label={by < 0 ? 'Previous handout' : 'Next handout'}
        title={by < 0 ? 'Previous (←)' : 'Next (→)'}
      >
        {by < 0 ? <ChevronLeft className="size-6 sm:size-8" /> : <ChevronRight className="size-6 sm:size-8" />}
      </button>
    )
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/90 p-3 sm:p-6"
      onClick={onClose}
      onTouchStart={(e) => (swipe.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        const start = swipe.current
        swipe.current = null
        if (start === null || !onStep) return
        const moved = e.changedTouches[0].clientX - start
        if (Math.abs(moved) > 60) onStep(moved > 0 ? -1 : 1)
      }}
    >
      <div className="mb-2 flex items-start gap-3 text-white">
        <div className="mr-auto min-w-0">
          <div className="font-display text-xl">{handout.title || 'Handout'}</div>
          <div className="text-xs text-white/60">
            {handout.campaignName} · {timeAgo(handout.receivedAt)}
            {position && position.total > 1 && ` · ${position.index + 1} / ${position.total}`}
          </div>
        </div>
        <button className="rounded-full bg-white/10 p-1.5" onClick={onClose} aria-label="Close">
          <X className="size-5" />
        </button>
      </div>
      {arrow(-1)}
      {arrow(1)}
      {handout.image && (
        <img
          src={handout.image}
          alt={handout.title}
          className="min-h-0 flex-1 object-contain"
          onClick={(e) => e.stopPropagation()}
        />
      )}
      {handout.text && (
        <p
          className="mx-auto mt-3 max-h-[40vh] max-w-2xl overflow-y-auto rounded-lg bg-white/10 p-3 whitespace-pre-wrap text-white"
          onClick={(e) => e.stopPropagation()}
        >
          {handout.text}
        </p>
      )}
    </div>,
    document.body,
  )
}

/** Handouts the player kept from the GM, on the campaign page. */
export function HandoutsSection({ characterId }: { characterId: string }) {
  const handouts = useLiveQuery(
    async () => (await db.handouts.where('characterId').equals(characterId).sortBy('receivedAt')).reverse(),
    [characterId],
  )
  const [openId, setOpenId] = useState<string | null>(null)
  if (!handouts?.length) return null
  const index = handouts.findIndex((h) => h.id === openId)
  const open = index >= 0 ? handouts[index] : null
  const step = (by: -1 | 1) => setOpenId(handouts[(index + by + handouts.length) % handouts.length].id)
  return (
    <Section title="Handouts" icon={<FileImage className="size-4" />} className="lg:col-span-2">
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {handouts.map((h) => (
          <li key={h.id} className="relative overflow-hidden rounded-lg border border-line bg-bg/40">
            <button className="block w-full text-left" onClick={() => setOpenId(h.id)}>
              {h.image ? (
                <img src={h.image} alt="" className="aspect-video w-full object-cover" />
              ) : (
                <p className="line-clamp-4 aspect-video p-2 text-xs whitespace-pre-wrap text-muted">{h.text}</p>
              )}
              <div className="truncate px-2 py-1 text-sm font-semibold">{h.title || 'Handout'}</div>
            </button>
            <button
              className="absolute top-1 right-1 rounded-full bg-black/60 p-1 text-white/80 hover:text-danger"
              onClick={() => {
                if (confirm(`Throw away "${h.title || 'this handout'}"?`)) void db.handouts.delete(h.id)
              }}
              aria-label="Delete handout"
            >
              <Trash2 className="size-3.5" />
            </button>
          </li>
        ))}
      </ul>
      {open && (
        <HandoutViewer
          handout={open}
          onClose={() => setOpenId(null)}
          onStep={handouts.length > 1 ? step : undefined}
          position={{ index, total: handouts.length }}
        />
      )}
    </Section>
  )
}
