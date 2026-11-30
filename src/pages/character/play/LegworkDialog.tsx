import { Search } from 'lucide-react'
import { useState } from 'react'
import { noAutofill } from '../../../components/noAutofill'
import type { Campaign } from '../../../db/db'
import {
  askContact,
  COST_PER_EXTRA_LEVEL,
  LEGWORK_LEVELS,
  matrixSearchPool,
  type ContactLegwork,
} from '../../../rules/sr6/legwork'
import { recordRoll, rollPool, type Roll } from '../../../rules/sr6/play'
import { postChat } from '../../../share/chat'
import type { CharacterContext } from '../CharacterPage'
import { Counter, PlayDialog, RollStep } from './RollStep'

type Method = 'contact' | 'matrix' | 'other'

/**
 * Dig into one legwork question: ask a contact, search the Matrix, or anything
 * else the GM allows. The result goes to the campaign's chat, where the GM
 * sees it and shows what was found.
 */
export function LegworkDialog({
  character,
  update,
  campaign,
  jobId,
  topicId,
  question,
  onClose,
}: CharacterContext & {
  campaign: Campaign
  jobId: string
  topicId: string
  question: string
  onClose: () => void
}) {
  const [method, setMethod] = useState<Method>(character.contacts.length ? 'contact' : 'matrix')
  const [contactId, setContactId] = useState(character.contacts[0]?.id ?? '')
  const [otherPool, setOtherPool] = useState(6)
  const [otherHow, setOtherHow] = useState('')
  const [asked, setAsked] = useState<ContactLegwork | null>(null)
  const [roll, setRoll] = useState<Roll | null>(null)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const contact = character.contacts.find((c) => c.id === contactId)
  const pool = method === 'matrix' ? matrixSearchPool(character) : otherPool
  const level = method === 'contact' ? (asked?.level ?? null) : (roll?.hits ?? null)
  const how =
    method === 'contact'
      ? `asked ${contact?.name || 'a contact'}`
      : method === 'matrix'
        ? 'Matrix search'
        : otherHow.trim() || 'legwork'

  const reset = (m: Method) => {
    setMethod(m)
    setAsked(null)
    setRoll(null)
  }

  const send = async () => {
    if (level === null) return
    setError('')
    try {
      await postChat(campaign, {
        from: { kind: 'runner', name: character.name, characterId: character.id },
        text:
          method === 'contact' && asked?.forSale
            ? `${contact?.name} knows ${asked.forSale} more for about ${(asked.forSale * COST_PER_EXTRA_LEVEL).toLocaleString()}¥`
            : '',
        legwork: { jobId, topicId, question, method: how, level },
      })
      setSent(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <PlayDialog
      title="Legwork"
      icon={<Search className="size-5 text-accent" />}
      onClose={onClose}
      footer={
        sent ? (
          <button className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        ) : (
          <>
            <button className="btn" onClick={onClose}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={() => void send()} disabled={level === null}>
              Tell the GM
            </button>
          </>
        )
      }
    >
      <p className="font-semibold">“{question}”</p>
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ['contact', 'Ask a contact'],
            ['matrix', 'Matrix search'],
            ['other', 'Something else'],
          ] as [Method, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            className={`chip cursor-pointer ${method === id ? 'border-accent bg-accent/15 text-accent' : 'text-muted'}`}
            onClick={() => reset(id)}
            disabled={id === 'contact' && !character.contacts.length}
          >
            {label}
          </button>
        ))}
      </div>

      {method === 'contact' ? (
        <div className="grid gap-2">
          <select
            className="input w-full py-1.5"
            value={contactId}
            onChange={(e) => {
              setContactId(e.target.value)
              setAsked(null)
            }}
            aria-label="Contact"
          >
            {character.contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name || 'Unnamed'}
                {c.role ? ` (${c.role})` : ''} · Connection {c.connection}, Loyalty {c.loyalty}
              </option>
            ))}
          </select>
          <p className="text-xs text-muted">
            The contact’s Connection ×2 says what they know; your Influence + Charisma + their Loyalty says how much
            they share for free (CRB p. 51).
          </p>
          {!asked ? (
            <button
              className="btn btn-primary"
              disabled={!contact}
              onClick={() => {
                if (!contact) return
                const result = askContact(character, contact)
                setAsked(result)
                update((c) => recordRoll(c, `Legwork: ask ${contact.name || 'contact'}`, result.shares))
              }}
            >
              Ask {contact?.name || 'them'}
            </button>
          ) : (
            <div className="rounded-lg border border-line bg-bg/40 p-3 text-sm">
              <p>
                {contact?.name} knows <strong>{asked.knows.hits}</strong>; you got them to share{' '}
                <strong>{asked.shares.hits}</strong>.
              </p>
              <p className="mt-1 text-base">
                You learn <strong className="text-accent">{asked.level}</strong>{' '}
                {asked.level === 1 ? 'level' : 'levels'}
                {asked.level > 0 && (
                  <span className="text-sm text-muted"> · {LEGWORK_LEVELS[Math.min(10, asked.level)]}</span>
                )}
              </p>
              {asked.forSale > 0 && (
                <p className="mt-1 text-xs text-amber">
                  They know {asked.forSale} more, for about {(asked.forSale * COST_PER_EXTRA_LEVEL).toLocaleString()}¥.
                </p>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-2">
          {method === 'matrix' ? (
            <p className="text-xs text-muted">Electronics + Intuition, ten minutes of searching (CRB p. 183).</p>
          ) : (
            <div className="flex flex-wrap items-end gap-3">
              <label className="min-w-40 flex-1">
                <span className="mb-1 block text-xs text-muted">How?</span>
                <input
                  {...noAutofill}
                  className="input w-full py-1.5"
                  placeholder="Asking around at the bar, a knowledge skill…"
                  value={otherHow}
                  onChange={(e) => setOtherHow(e.target.value)}
                />
              </label>
              <Counter label="Dice" value={otherPool} min={1} max={30} onChange={setOtherPool} />
            </div>
          )}
          <RollStep
            label={method === 'matrix' ? 'Matrix search' : 'Roll'}
            pool={pool}
            roll={roll}
            onRoll={() => {
              const result = rollPool(pool)
              setRoll(result)
              update((c) => recordRoll(c, `Legwork: ${how}`, result))
            }}
          />
          {roll && (
            <p className="text-base">
              You learn <strong className="text-accent">{roll.hits}</strong> {roll.hits === 1 ? 'level' : 'levels'}
              {roll.hits > 0 && (
                <span className="text-sm text-muted"> · {LEGWORK_LEVELS[Math.min(10, roll.hits)]}</span>
              )}
            </p>
          )}
        </div>
      )}
      {sent && <p className="text-xs text-accent">Sent to the campaign’s commlink. The GM shows what you found.</p>}
      {error && <p className="text-xs text-danger">{error}</p>}
    </PlayDialog>
  )
}
