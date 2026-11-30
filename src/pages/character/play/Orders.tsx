import { PackageCheck, Truck, X } from 'lucide-react'
import { cancelOrder, deliverOrder, formatAvailability } from '../../../rules/sr6/shopping'
import type { CharacterContext } from '../CharacterPage'

/** Gear bought and not here yet: waiting for the GM, or on its way. */
export function OrdersList({ character, update }: CharacterContext) {
  const orders = character.play.orders
  if (orders.length === 0) return null
  return (
    <div>
      <h3 className="mb-1.5 flex items-center gap-1.5 text-xs tracking-wider text-muted uppercase">
        <Truck className="size-3.5" /> On order
      </h3>
      <ul className="grid gap-1 text-sm">
        {orders.map((o) => (
          <li key={o.id} className="flex flex-wrap items-center gap-2 rounded-md bg-bg/50 px-2 py-1.5">
            <div className="min-w-0 flex-1">
              <div className="truncate">
                {o.name}{' '}
                <span className="text-xs text-muted">
                  · {formatAvailability({ rating: o.availability, legality: o.legality })} · {o.via} ·{' '}
                  {o.cost.toLocaleString()}¥
                </span>
              </div>
              <div className="text-xs" title={o.breakdown}>
                {o.status === 'asking-gm' ? (
                  <span className="text-amber">Waiting for the GM’s OK</span>
                ) : o.daysLeft === null ? (
                  <span className="text-muted">On its way; the GM says when it’s here</span>
                ) : (
                  <span className="text-muted">
                    Arrives in {o.daysLeft} {o.daysLeft === 1 ? 'day' : 'days'}
                  </span>
                )}
              </div>
            </div>
            {o.status === 'ordered' && (
              <button className="btn px-2 py-0.5 text-xs" onClick={() => update((c) => deliverOrder(c, o.id))}>
                <PackageCheck className="size-3.5" /> It’s here
              </button>
            )}
            <button
              className="text-muted hover:text-danger"
              aria-label={`Cancel ${o.name} and get the money back`}
              title="Cancel and get the money back"
              onClick={() => {
                if (confirm(`Cancel ${o.name} and get ${o.cost.toLocaleString()}¥ back?`))
                  update((c) => cancelOrder(c, o.id, 'Cancelled'))
              }}
            >
              <X className="size-4" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
