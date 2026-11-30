import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeftRight } from 'lucide-react'
import { useState } from 'react'
import { NumberInput } from '../../../components/ui'
import { db } from '../../../db/db'
import { convertKarma, DEFAULT_KARMA_RATE } from '../../../rules/sr6/play'
import { campaignSettings } from '../../../share/settingsBoard'
import type { CharacterContext } from '../CharacterPage'
import { Counter, PlayDialog } from './RollStep'

const yen = (n: number) => `${n.toLocaleString()}¥`

/**
 * Swap karma for nuyen or the other way round, at the campaign's rate (set by
 * the GM) or 2,000¥ a karma (SWC p. 153). One entry in the log, so it can be undone.
 */
export function KarmaSwapDialog({ character, update, onClose }: CharacterContext & { onClose: () => void }) {
  const campaign = useLiveQuery(
    async () =>
      (await db.campaigns
        .filter((c) => c.role === 'player' && !c.closed && c.characterIds.includes(character.id))
        .first()) ?? null,
    [character.id],
  )
  const [direction, setDirection] = useState<'toNuyen' | 'toKarma'>('toNuyen')
  const [karma, setKarma] = useState(1)
  const [ownRate, setOwnRate] = useState(DEFAULT_KARMA_RATE)
  const rate = campaign ? campaignSettings(campaign).karmaRate : ownRate
  const most = direction === 'toNuyen' ? character.karma.available : Math.floor(character.nuyen / rate)
  const amount = Math.min(karma, most)
  const nuyen = amount * rate

  const swap = () => {
    if (amount <= 0) return
    update((c) => convertKarma(c, direction, amount, rate))
    onClose()
  }

  return (
    <PlayDialog
      title="Swap karma and nuyen"
      icon={<ArrowLeftRight className="size-5 text-accent" />}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={swap} disabled={amount <= 0}>
            <ArrowLeftRight className="size-4" /> Swap
          </button>
        </>
      }
    >
      <div className="flex gap-1.5">
        {(
          [
            ['toNuyen', 'Karma → nuyen'],
            ['toKarma', 'Nuyen → karma'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            className={`chip cursor-pointer ${direction === id ? 'border-accent bg-accent/15 text-accent' : 'text-muted'}`}
            onClick={() => setDirection(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <Counter label="Karma" value={amount} max={Math.max(0, most)} onChange={setKarma} />
      <div className="rounded-lg border border-line bg-bg/40 p-3">
        {amount > 0 ? (
          <p className="text-base">
            {direction === 'toNuyen' ? (
              <>
                Give <strong className="text-amber">{amount} karma</strong>, get{' '}
                <strong className="text-accent">{yen(nuyen)}</strong>
              </>
            ) : (
              <>
                Pay <strong className="text-danger">{yen(nuyen)}</strong>, get{' '}
                <strong className="text-amber">{amount} karma</strong>
              </>
            )}
          </p>
        ) : (
          <p className="text-muted">
            {direction === 'toNuyen' ? 'No karma to swap.' : `Not enough nuyen: a karma costs ${yen(rate)}.`}
          </p>
        )}
        <p className="mt-1 text-xs text-muted">
          You have {character.karma.available} karma and {yen(character.nuyen)}.
        </p>
      </div>
      {campaign ? (
        <p className="text-xs text-muted">
          {yen(rate)} per karma, the rate your GM set for {campaign.name}.
        </p>
      ) : (
        <label className="flex items-center gap-2 text-xs text-muted">
          Rate
          <span className="w-24">
            <NumberInput value={ownRate} min={100} max={100_000} onChange={(n) => setOwnRate(Math.max(100, n))} />
          </span>
          ¥ per karma · 2,000 in Working for the Man / the People (SWC p. 153)
        </label>
      )}
    </PlayDialog>
  )
}
