import { Flame, IdCard } from 'lucide-react'
import { Link } from 'react-router'
import { Section } from '../../../components/ui'
import { MentionField } from '../../../notes/MentionField'
import { BURN_HEAT, licensesOn, setSin, SIN_STATUSES, sinToBurn } from '../../../rules/sr6/sins'
import type { CharacterContext } from '../CharacterPage'

/**
 * The runner's SINs at the table: which one they're using, which are flagged
 * or burned, the licenses on each, and a note per SIN.
 */
export function SinsSection({ character, update }: CharacterContext) {
  // Heat 10 burns one SIN (CRB p. 236); once one is burned, the warning has done its job.
  const burn =
    character.heat >= BURN_HEAT && !character.sins.some((s) => s.status === 'burned') ? sinToBurn(character) : undefined
  return (
    <Section title="SINs & licenses" icon={<IdCard className="size-4" />}>
      {character.sins.length === 0 ? (
        <p className="text-sm text-muted">
          No SINs on the sheet.{' '}
          <Link to={`/character/${character.id}/edit`} className="text-accent hover:underline">
            Add them on the Edit tab
          </Link>
          .
        </p>
      ) : (
        <ul className="grid gap-2">
          {character.sins.map((sin) => {
            const licenses = licensesOn(character, sin)
            const status = SIN_STATUSES.find((s) => s.id === sin.status) ?? SIN_STATUSES[0]
            return (
              <li
                key={sin.id}
                className={`rounded-lg border p-2.5 text-sm ${sin.inUse ? 'border-accent/60 bg-accent/5' : 'border-line bg-bg/40'} ${sin.status === 'burned' ? 'opacity-70' : ''}`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <span className={`font-semibold ${sin.status === 'burned' ? 'line-through' : ''}`}>
                      {sin.name || 'Unnamed SIN'}
                    </span>{' '}
                    <span className="text-xs text-muted">{sin.rating > 0 ? `Rating ${sin.rating}` : 'Real SIN'}</span>
                  </div>
                  <label className="flex items-center gap-1 text-xs" title="The identity you're using right now">
                    <input
                      type="radio"
                      name={`sin-in-use-${character.id}`}
                      className="accent-accent"
                      checked={sin.inUse}
                      onChange={() => update((c) => setSin(c, sin.id, { inUse: true }))}
                      disabled={sin.status === 'burned'}
                    />
                    Using
                  </label>
                  <select
                    className={`input w-auto py-0.5 text-xs ${status.tone}`}
                    value={sin.status}
                    title={status.hint}
                    onChange={(e) =>
                      update((c) =>
                        setSin(c, sin.id, {
                          status: e.target.value as typeof sin.status,
                          ...(e.target.value === 'burned' ? { inUse: false } : {}),
                        }),
                      )
                    }
                    aria-label={`Status of ${sin.name || 'this SIN'}`}
                  >
                    {SIN_STATUSES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                {licenses.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {licenses.map((l) => (
                      <span
                        key={l.id}
                        className={`chip text-[11px] ${sin.status === 'burned' ? 'text-muted line-through' : ''}`}
                      >
                        {l.name || 'License'}
                        {l.rating > 0 && ` ${l.rating}`}
                      </span>
                    ))}
                  </div>
                )}
                <div className="mt-1.5">
                  <MentionField
                    className="min-h-9 text-xs"
                    placeholder="A note: who knows this face, where it's been used…"
                    value={sin.notes}
                    onChange={(notes) => update((c) => setSin(c, sin.id, { notes }))}
                    showTags={false}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {burn && (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-danger/40 bg-danger/10 p-2 text-xs">
          <Flame className="size-4 text-danger" />
          <span className="min-w-0 flex-1">
            Heat {character.heat}: the team’s lowest-rated SIN is burned (CRB p. 236). Is it {burn.name || 'this one'}?
          </span>
          <button
            className="btn px-2 py-0.5 text-xs text-danger"
            onClick={() => update((c) => setSin(c, burn.id, { status: 'burned', inUse: false }))}
          >
            Burn {burn.name || 'it'}
          </button>
        </div>
      )}
    </Section>
  )
}
