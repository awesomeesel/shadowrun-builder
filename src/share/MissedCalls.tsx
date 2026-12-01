import { PhoneMissed } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { useMissedCalls } from './useMissedCalls'

/** On the campaign page: calls the player ignored, until they read them in the commlink. */
export function MissedCallsBar({ roomId }: { roomId: string }) {
  const missed = useMissedCalls(roomId)
  const [, setParams] = useSearchParams()
  if (!missed.length) return null
  return (
    <button
      className="flex w-full items-center gap-3 rounded-xl border border-danger/40 bg-danger/10 px-4 py-2.5 text-left text-sm hover:bg-danger/15"
      onClick={() => setParams({ chat: '1' })}
    >
      <PhoneMissed className="size-5 shrink-0 text-danger" />
      <span className="min-w-0 flex-1">
        <span className="font-semibold">{missed.length === 1 ? 'Missed call' : `${missed.length} missed calls`}</span>{' '}
        <span className="text-muted">
          from {[...new Set(missed.map((m) => (m.from.kind === 'gm' ? 'an unknown caller' : m.from.name)))].join(', ')}{' '}
          · {new Date(missed[0].createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      </span>
      <span className="text-xs text-accent">Open commlink</span>
    </button>
  )
}
