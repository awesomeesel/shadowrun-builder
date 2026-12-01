import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db } from '../db/db'
import { CALLS_EVENT, missedCalls, missedIds } from './calls'
import { lastRead } from './chat'

/** Re-render when missed calls or read marks change (here or in another tab). */
function useCallsTick(): number {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const bump = () => setTick((t) => t + 1)
    window.addEventListener(CALLS_EVENT, bump)
    window.addEventListener('storage', bump)
    return () => {
      window.removeEventListener(CALLS_EVENT, bump)
      window.removeEventListener('storage', bump)
    }
  }, [])
  return tick
}

/** Missed calls in a campaign, newest first. */
export function useMissedCalls(roomId: string) {
  const tick = useCallsTick()
  const messages = useLiveQuery(() => db.chatMessages.where('roomId').equals(roomId).toArray(), [roomId])
  void tick
  return missedCalls(messages ?? [], missedIds(), lastRead(roomId))
}
