import { useLiveQuery } from 'dexie-react-hooks'
import { BookOpen, Dices, ShoppingCart, Store, UserRound } from 'lucide-react'
import { useState } from 'react'
import { CatalogPicker } from '../../../components/CatalogPicker'
import { noAutofill } from '../../../components/noAutofill'
import { NumberInput } from '../../../components/ui'
import { db, type CatalogEntry } from '../../../db/db'
import { GearSchema } from '../../../model/character'
import { recordRoll } from '../../../rules/sr6/play'
import {
  contactQuote,
  formatAvailability,
  licenseCheck,
  parseAvailability,
  placeOrder,
  rushTest,
  stepsNeeded,
  storeQuote,
  type Availability,
  type Legality,
  type Quote,
} from '../../../rules/sr6/shopping'
import type { CharacterContext } from '../CharacterPage'
import { Counter, PlayDialog } from './RollStep'

interface Picked {
  name: string
  list: string
  item: Record<string, unknown>
  /** Cost of one. */
  cost: number
  /** As printed in the book, when it came from one. */
  printed: string
}

type Source = 'store' | 'contact'

/** An item picked from the books, ready to buy. */
export interface ShopPick {
  list: string
  item: Record<string, unknown>
  entry?: CatalogEntry
  rating: number
}

/** What the dialog needs from a pick: name, price, and the Availability the book prints. */
function fromPick(p: ShopPick): { picked: Picked; availability: Availability | null } {
  const printed = p.entry && 'availability' in p.entry ? p.entry.availability : ''
  return {
    picked: { name: String(p.item.name ?? ''), list: p.list, item: p.item, cost: Number(p.item.cost ?? 0), printed },
    availability: parseAvailability(printed, p.rating),
  }
}

const yen = (n: number) => `${n.toLocaleString()}¥`

/**
 * Buy gear the way the books describe: from a shop or the Matrix (legal or
 * licensed, with delivery time), or through a contact (Connection, Heat and
 * Loyalty, a finder's fee, maybe a rush). Optionally the GM says yes first.
 */
export function ShopDialog({
  character,
  update,
  onClose,
  initial,
}: CharacterContext & {
  /** Called with true after a purchase, false (or nothing) when cancelled. */
  onClose: (bought?: boolean) => void
  initial?: ShopPick
}) {
  const start = initial ? fromPick(initial) : null
  const [picking, setPicking] = useState(false)
  const [picked, setPicked] = useState<Picked | null>(start?.picked ?? null)
  const [name, setName] = useState(start?.picked.name ?? '')
  const [unitCost, setUnitCost] = useState(start?.picked.cost ?? 0)
  const [quantity, setQuantity] = useState(1)
  const [availability, setAvailability] = useState<Availability>(start?.availability ?? { rating: 2, legality: '' })
  const [source, setSource] = useState<Source>('store')
  const [licenseId, setLicenseId] = useState('')
  const [expedite, setExpedite] = useState(0)
  const [licenseResult, setLicenseResult] = useState<{ passed: boolean; text: string } | null>(null)
  const [contactId, setContactId] = useState(character.contacts[0]?.id ?? '')
  const [extraSteps, setExtraSteps] = useState<number | null>(null)
  const [finderFee, setFinderFee] = useState<boolean | null>(null)
  const [rush, setRush] = useState(false)
  const [rushDice, setRushDice] = useState(0)
  const [rushResult, setRushResult] = useState<{ passed: boolean; text: string } | null>(null)
  const shared = useLiveQuery(
    () => db.campaigns.filter((c) => c.role === 'player' && !c.closed && c.characterIds.includes(character.id)).count(),
    [character.id],
  )
  const [askGm, setAskGm] = useState<boolean | null>(null)
  const asking = askGm ?? !!shared

  const contact = character.contacts.find((c) => c.id === contactId)
  const license = character.licenses.find((l) => l.id === licenseId)
  const cost = unitCost * Math.max(1, quantity)
  const steps = extraSteps ?? (contact ? stepsNeeded(contact.connection, availability.rating) : 0)
  const fee = finderFee ?? /fixer/i.test(contact?.role ?? '')
  const quote: Quote | null =
    source === 'store'
      ? storeQuote({ cost, availability, expedite, hasLicense: !!license })
      : contact
        ? contactQuote({
            cost,
            availability,
            connection: contact.connection,
            loyalty: contact.loyalty,
            heat: character.heat,
            extraSteps: steps,
            finderFee: fee,
            rush: rush ? { extraDice: rushDice } : null,
          })
        : null
  const needsLicenseCheck = source === 'store' && availability.legality === 'L' && !!license
  const blockedByLicense = needsLicenseCheck && (!licenseResult || !licenseResult.passed)
  const blockedByRush = source === 'contact' && rush && (!rushResult || !rushResult.passed)
  const short = quote ? quote.price > character.nuyen : false
  const canBuy = !!name.trim() && cost > 0 && !!quote?.ok && !blockedByLicense && !blockedByRush

  const resetChecks = () => {
    setLicenseResult(null)
    setRushResult(null)
  }

  const choose = (p: Picked, avail: Availability | null) => {
    setPicked(p)
    setName(p.name)
    setUnitCost(p.cost)
    setQuantity(1)
    if (avail) setAvailability(avail)
    setExtraSteps(null)
    resetChecks()
  }

  const buy = () => {
    if (!quote || !canBuy) return
    const label = quantity > 1 ? `${quantity}× ${name.trim()}` : name.trim()
    const list = picked?.list ?? 'gear'
    const base = picked?.item ?? GearSchema.parse({ name: name.trim(), cost: unitCost })
    const item = list === 'gear' ? { ...base, name: name.trim(), quantity: Math.max(1, quantity) } : base
    const days = source === 'store' ? quote.days : rush && rushResult?.passed ? 0 : null
    update((c) =>
      placeOrder(c, {
        name: label,
        list,
        item,
        cost: quote.price,
        availability: availability.rating,
        legality: availability.legality,
        via:
          source === 'store'
            ? 'Shop / Matrix'
            : `${contact?.name || 'Contact'}${contact?.role ? ` (${contact.role})` : ''}`,
        daysLeft: days,
        status: asking ? 'asking-gm' : 'ordered',
        breakdown: quote.lines.map((l) => `${l.label} ${yen(l.amount)}`).join(' · '),
      }),
    )
    onClose(true)
  }

  return (
    <>
      <PlayDialog
        title="Shop"
        icon={<ShoppingCart className="size-5 text-accent" />}
        onClose={() => onClose(false)}
        footer={
          <>
            <button className="btn" onClick={() => onClose(false)}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={buy} disabled={!canBuy}>
              <ShoppingCart className="size-4" />
              {asking ? 'Ask the GM' : 'Buy'}
              {quote && cost > 0 ? ` · ${yen(quote.price)}` : ''}
            </button>
          </>
        }
      >
        <section className="grid gap-2">
          <div className="flex items-center gap-2">
            <h3 className="mr-auto text-xs tracking-wider text-muted uppercase">What</h3>
            <button className="btn px-2 py-1 text-xs" onClick={() => setPicking(true)}>
              <BookOpen className="size-3.5" /> From your books
            </button>
          </div>
          <input
            {...noAutofill}
            className="input w-full"
            placeholder="Medkit, Ares Predator VI, fake SIN…"
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              if (picked && e.target.value !== picked.name) setPicked(null)
            }}
            aria-label="Item"
          />
          <div className="flex flex-wrap items-end gap-3">
            <label className="w-28">
              <span className="mb-1 block text-[11px] text-muted">Price each (¥)</span>
              <NumberInput value={unitCost} min={0} onChange={setUnitCost} />
            </label>
            <label className="w-20">
              <span className="mb-1 block text-[11px] text-muted">How many</span>
              <NumberInput value={quantity} min={1} max={99} onChange={setQuantity} />
            </label>
            <label className="w-20">
              <span className="mb-1 block text-[11px] text-muted">Availability</span>
              <NumberInput
                value={availability.rating}
                min={0}
                max={12}
                onChange={(rating) => {
                  setAvailability({ ...availability, rating })
                  setExtraSteps(null)
                  resetChecks()
                }}
              />
            </label>
            <label>
              <span className="mb-1 block text-[11px] text-muted">Legal?</span>
              <select
                className="input py-1.5"
                value={availability.legality}
                onChange={(e) => {
                  setAvailability({ ...availability, legality: e.target.value as Legality })
                  resetChecks()
                }}
              >
                <option value="">Legal</option>
                <option value="L">License (L)</option>
                <option value="I">Illegal (I)</option>
              </select>
            </label>
          </div>
          {!picked && name.trim() && (
            <p className="text-xs text-muted">
              Typed in, it goes on your gear list. Pick it from your books to get a weapon, armor or ’ware with its
              stats.
            </p>
          )}
          {picked?.printed && (
            <p className="text-xs text-muted">
              The book says Availability {picked.printed}. Availability: 1 is anywhere, 4 is specialty, 7+ is made to
              order (CRB p. 245).
            </p>
          )}
        </section>

        <section className="grid gap-2">
          <h3 className="text-xs tracking-wider text-muted uppercase">Where from</h3>
          <div className="flex gap-1.5">
            <button
              className={`chip cursor-pointer ${source === 'store' ? 'border-accent bg-accent/15 text-accent' : 'text-muted'}`}
              onClick={() => {
                setSource('store')
                resetChecks()
              }}
            >
              <Store className="size-3.5" /> Shop or Matrix
            </button>
            <button
              className={`chip cursor-pointer ${source === 'contact' ? 'border-accent bg-accent/15 text-accent' : 'text-muted'}`}
              onClick={() => {
                setSource('contact')
                resetChecks()
              }}
              disabled={character.contacts.length === 0}
              title={character.contacts.length ? undefined : 'No contacts on the sheet'}
            >
              <UserRound className="size-3.5" /> A contact
            </button>
          </div>

          {source === 'store' ? (
            <div className="grid gap-2">
              <p className="text-xs text-muted">
                Legal gear, or licensed gear with a license. Delivery takes days equal to the Availability; expedited
                shipping is 10% more and 2 days faster (SWC p. 155).
              </p>
              {availability.legality === 'L' && (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    className="input min-w-0 flex-1 py-1.5"
                    value={licenseId}
                    onChange={(e) => {
                      setLicenseId(e.target.value)
                      resetChecks()
                    }}
                    aria-label="License"
                  >
                    <option value="">
                      {character.licenses.length ? 'Pick a license' : 'No licenses on the sheet'}
                    </option>
                    {character.licenses.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name || 'License'} · rating {l.rating}
                        {l.sin ? ` · on ${l.sin}` : ''}
                      </option>
                    ))}
                  </select>
                  {license && (
                    <button
                      className="btn px-2 py-1 text-xs"
                      onClick={() => {
                        const r = licenseCheck(license.rating, availability.rating)
                        update((c) => recordRoll(c, `License check (${license.name || 'license'})`, r.license))
                        setLicenseResult({
                          passed: r.passed,
                          text: r.passed
                            ? `License holds: ${r.license.hits} hits against ${r.shop.hits}.`
                            : `Flagged: ${r.license.hits} hits against ${r.shop.hits}. The account is on hold for 7 days; if the gear is ever tied to a crime, the license and SIN are burned.`,
                        })
                      }}
                      disabled={!!licenseResult}
                    >
                      <Dices className="size-3.5" /> License check
                    </button>
                  )}
                </div>
              )}
              {licenseResult && (
                <p className={`text-xs ${licenseResult.passed ? 'text-accent' : 'text-danger'}`}>
                  {licenseResult.text}
                </p>
              )}
              <Counter label="Expedited shipping" value={expedite} max={4} onChange={setExpedite} />
            </div>
          ) : (
            <div className="grid gap-2">
              <select
                className="input w-full py-1.5"
                value={contactId}
                onChange={(e) => {
                  setContactId(e.target.value)
                  setExtraSteps(null)
                  setFinderFee(null)
                  resetChecks()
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
                A contact finds gear below their Connection; each 50% extra reaches 1 higher. Heat above their Loyalty
                costs 10% a point (CRB p. 245, SWC p. 194).
              </p>
              <div className="flex flex-wrap items-end gap-4">
                <Counter label="Pay extra to reach (+50% each)" value={steps} max={6} onChange={setExtraSteps} />
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    className="size-4 accent-accent"
                    checked={fee}
                    onChange={(e) => setFinderFee(e.target.checked)}
                  />
                  Finder’s fee 10% (fixers)
                </label>
              </div>
              <label className="flex items-start gap-2 text-xs">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 accent-accent"
                  checked={rush}
                  onChange={(e) => {
                    setRush(e.target.checked)
                    resetChecks()
                  }}
                />
                <span>
                  In a hurry: within the hour
                  <span className="block text-muted">
                    The contact rolls Connection × 2 against the Availability; 25% extra buys a die. Heat then costs 10%
                    a point (SWC p. 195).
                  </span>
                </span>
              </label>
              {rush && contact && (
                <div className="flex flex-wrap items-end gap-3">
                  <Counter
                    label="Extra dice (+25% each)"
                    value={rushDice}
                    max={contact.connection}
                    onChange={setRushDice}
                  />
                  <button
                    className="btn px-2 py-1 text-xs"
                    disabled={!!rushResult || !quote?.ok}
                    onClick={() => {
                      const r = rushTest(contact.connection, rushDice, availability.rating)
                      setRushResult({
                        passed: r.passed,
                        text: r.passed
                          ? `${r.roll.hits} hits: they’ll have it within the hour.`
                          : `${r.roll.hits} hits of ${availability.rating}: not that fast. Untick the rush to order it the normal way.`,
                      })
                    }}
                  >
                    <Dices className="size-3.5" /> Roll for {contact.name || 'the contact'} (
                    {contact.connection * 2 + rushDice} dice)
                  </button>
                </div>
              )}
              {rushResult && (
                <p className={`text-xs ${rushResult.passed ? 'text-accent' : 'text-amber'}`}>{rushResult.text}</p>
              )}
            </div>
          )}
        </section>

        {quote && cost > 0 && (
          <section className="rounded-lg border border-line bg-bg/40 p-3">
            <ul className="grid gap-0.5 text-xs">
              {quote.lines.map((l) => (
                <li key={l.label} className="flex justify-between gap-2">
                  <span className="text-muted">{l.label}</span>
                  <span className="tabular-nums">{yen(l.amount)}</span>
                </li>
              ))}
              <li className="mt-1 flex justify-between gap-2 border-t border-line pt-1 font-semibold">
                <span>Total · Availability {formatAvailability(availability)}</span>
                <span className="tabular-nums">{yen(quote.price)}</span>
              </li>
            </ul>
            {!quote.ok && <p className="mt-1.5 text-xs text-danger">{quote.reason}</p>}
            {quote.ok && (
              <p className="mt-1.5 text-xs text-muted">
                {source === 'store'
                  ? quote.days
                    ? `Arrives in ${quote.days} ${quote.days === 1 ? 'day' : 'days'}; downtime brings it, or mark it arrived.`
                    : 'Yours today.'
                  : rush && rushResult?.passed
                    ? 'Yours within the hour.'
                    : 'The GM decides how long it takes; mark it arrived when it does.'}
              </p>
            )}
            {short && <p className="mt-1 text-xs text-amber">That’s more than the {yen(character.nuyen)} you have.</p>}
          </section>
        )}

        {shared ? (
          <label className="flex items-start gap-2 text-xs">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-accent"
              checked={asking}
              onChange={(e) => setAskGm(e.target.checked)}
            />
            <span>
              Ask the GM first
              <span className="block text-muted">
                The money is set aside now; the GM says yes or no from their screen, and a no gives it back.
              </span>
            </span>
          </label>
        ) : null}
      </PlayDialog>
      {picking && (
        <CatalogPicker
          kinds={['weapon', 'armor', 'gear', 'augmentation', 'matrixDevice', 'vehicle']}
          onClose={() => setPicking(false)}
          onAdd={(list, item, entry, rating) => {
            const { picked: p, availability: a } = fromPick({
              list,
              item: item as unknown as Record<string, unknown>,
              entry,
              rating: rating ?? 0,
            })
            choose(p, a)
            setPicking(false)
          }}
        />
      )}
    </>
  )
}
