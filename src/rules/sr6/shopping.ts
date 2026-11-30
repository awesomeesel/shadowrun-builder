/**
 * Buying gear, in our own words.
 *
 * - Availability 1–9; (L) needs a license, (I) is illegal (Core Rulebook p. 245).
 * - A contact can find gear whose Availability is below their Connection
 *   (Core Rulebook p. 245). Paying 50% more stretches that by 1 per step; when
 *   your Heat is above their Loyalty, each point over adds 10% (Sixth World
 *   Companion p. 194). Fixers take a 10% finder's fee (Sixth World Companion p. 155).
 * - In a hurry: the contact rolls Connection + Connection against the
 *   Availability to get it within the hour; each extra 25% of the price buys a
 *   die, up to Connection more; it then costs 10% more per point of Heat
 *   (Sixth World Companion p. 195).
 * - Legal gear from a shop or the Matrix arrives in days equal to its
 *   Availability; 10% more for expedited shipping takes 2 days off. With a
 *   license, roll the license rating against the Availability first; failing
 *   puts the account on hold for 7 days (Sixth World Companion p. 155).
 */
import { OrderSchema, type Character, type Order } from '../../model/character'
import { addDevice } from './matrix'
import { addLedgerEntry, rollPool, type Roll } from './play'

export type Legality = '' | 'L' | 'I'

export interface Availability {
  rating: number
  legality: Legality
}

/**
 * Read an Availability as printed: "4", "3(L)", "6 (I)", "Rating", "Rating/2(L)",
 * "(Rating+2)I". Null when it can't be worked out.
 */
export function parseAvailability(text: string, rating = 0): Availability | null {
  let t = text.trim().replace(/[–—]/g, '-')
  if (!t || t === '-') return null
  let legality: Legality = ''
  const legal = t.match(/\(?\s*([LI])\s*\)?\s*$/)
  if (legal) {
    legality = legal[1] as Legality
    t = t.slice(0, legal.index).trim()
  }
  t = t
    .replace(/^\((.*)\)$/, '$1')
    .replace(/\s+/g, '')
    .toLowerCase()
  let value: number | null = null
  const plain = t.match(/^\d+$/)
  if (plain) value = Number(t)
  else {
    const m = t.match(/^rating(?:([x×*/+])(\d+))?$/)
    if (m) {
      const n = Number(m[2] ?? 0)
      value = !m[1] ? rating : m[1] === '/' ? Math.ceil(rating / n) : m[1] === '+' ? rating + n : rating * n
    }
  }
  if (value === null || Number.isNaN(value)) return null
  return { rating: Math.max(0, Math.min(12, value)), legality }
}

export function formatAvailability(a: Availability): string {
  return `${a.rating}${a.legality ? `(${a.legality})` : ''}`
}

export interface QuoteLine {
  label: string
  amount: number
}

export interface Quote {
  ok: boolean
  /** Why it can't be bought this way. */
  reason?: string
  price: number
  lines: QuoteLine[]
  /** Days until it arrives; null when the GM decides. */
  days: number | null
}

const pct = (cost: number, percent: number) => Math.round((cost * percent) / 100)

/** From a shop or the Matrix: legal gear, or licensed gear with a license. */
export function storeQuote(options: {
  cost: number
  availability: Availability
  /** Times expedited shipping is paid for. */
  expedite: number
  hasLicense: boolean
}): Quote {
  const { cost, availability, expedite, hasLicense } = options
  const lines: QuoteLine[] = [{ label: 'List price', amount: cost }]
  if (expedite > 0) lines.push({ label: `Expedited shipping ×${expedite}`, amount: pct(cost, 10 * expedite) })
  const price = lines.reduce((s, l) => s + l.amount, 0)
  const days = Math.max(0, availability.rating - 2 * expedite)
  if (availability.legality === 'I')
    return { ok: false, reason: 'Illegal gear isn’t sold in shops: buy it through a contact.', price, lines, days }
  if (availability.legality === 'L' && !hasLicense)
    return { ok: false, reason: 'Needs a license: pick one, or buy it through a contact.', price, lines, days }
  return { ok: true, price, lines, days }
}

/** How many 50% steps a contact needs to reach this Availability. */
export function stepsNeeded(connection: number, availability: number): number {
  return Math.max(0, availability - connection + 1)
}

/** Through a contact. */
export function contactQuote(options: {
  cost: number
  availability: Availability
  connection: number
  loyalty: number
  heat: number
  /** 50% steps paid to reach higher Availability. */
  extraSteps: number
  finderFee: boolean
  /** Rush order: 25% steps for extra dice, and Heat costs 10% a point instead. */
  rush?: { extraDice: number } | null
}): Quote {
  const { cost, availability, connection, loyalty, heat, extraSteps, finderFee, rush } = options
  const lines: QuoteLine[] = [{ label: 'List price', amount: cost }]
  if (extraSteps > 0) lines.push({ label: `Stretching their reach +${extraSteps}`, amount: pct(cost, 50 * extraSteps) })
  if (rush) {
    if (rush.extraDice > 0)
      lines.push({ label: `Rush: +${rush.extraDice} dice`, amount: pct(cost, 25 * rush.extraDice) })
    if (heat > 0) lines.push({ label: `Rush with Heat ${heat}`, amount: pct(cost, 10 * heat) })
  } else if (heat > loyalty) {
    lines.push({ label: `Heat ${heat} over Loyalty ${loyalty}`, amount: pct(cost, 10 * (heat - loyalty)) })
  }
  if (finderFee) lines.push({ label: 'Finder’s fee', amount: pct(cost, 10) })
  const price = lines.reduce((s, l) => s + l.amount, 0)
  const reach = connection + extraSteps
  if (availability.rating >= reach) {
    return {
      ok: false,
      reason: `Connection ${connection}${extraSteps ? ` +${extraSteps}` : ''} only reaches Availability ${reach - 1}.`,
      price,
      lines,
      days: null,
    }
  }
  return { ok: true, price, lines, days: rush ? 0 : null }
}

/** Opposed license check: license rating against the Availability; the license needs more hits. */
export function licenseCheck(
  licenseRating: number,
  availability: number,
  random?: () => number,
): { license: Roll; shop: Roll; passed: boolean } {
  const license = rollPool(licenseRating, random)
  const shop = rollPool(availability, random)
  return { license, shop, passed: license.hits > shop.hits }
}

/** Rush order: Connection + Connection (+ bought dice) against Availability as the threshold. */
export function rushTest(
  connection: number,
  extraDice: number,
  availability: number,
  random?: () => number,
): { roll: Roll; passed: boolean } {
  const roll = rollPool(connection * 2 + Math.min(connection, extraDice), random)
  return { roll, passed: roll.hits >= availability }
}

/** Put an item on the character's list when it arrives. */
export function receiveItem(character: Character, list: string, item: Record<string, unknown>): Character {
  const fresh = { ...item, id: crypto.randomUUID() }
  if (list === 'matrixDevices') {
    return { ...character, matrixDevices: addDevice(character.matrixDevices, fresh as never) }
  }
  const key = list as keyof Character
  const current = character[key]
  if (!Array.isArray(current)) return character
  return { ...character, [key]: [...current, fresh] }
}

/** Pay and place an order. Arrives at once when it's here today and needs no OK from the GM. */
export function placeOrder(character: Character, order: Omit<Order, 'id' | 'placedAt'>, now = new Date()): Character {
  const placed = OrderSchema.parse({ ...order, placedAt: now.toISOString() })
  const paid = addLedgerEntry(
    character,
    { nuyen: -placed.cost, note: `Bought ${placed.name} (${placed.via})`, purchase: true },
    now,
  )
  if (placed.status === 'ordered' && placed.daysLeft === 0) return receiveItem(paid, placed.list, placed.item)
  return { ...paid, play: { ...paid.play, orders: [...paid.play.orders, placed] } }
}

/** It's here: onto the sheet. */
export function deliverOrder(character: Character, orderId: string): Character {
  const order = character.play.orders.find((o) => o.id === orderId)
  if (!order) return character
  const received = receiveItem(character, order.list, order.item)
  return { ...received, play: { ...received.play, orders: received.play.orders.filter((o) => o.id !== orderId) } }
}

/** Called off (or vetoed by the GM): the money comes back. */
export function cancelOrder(character: Character, orderId: string, note = 'Refund', now = new Date()): Character {
  const order = character.play.orders.find((o) => o.id === orderId)
  if (!order) return character
  const refunded = addLedgerEntry(character, { nuyen: order.cost, note: `${note}: ${order.name}`, purchase: true }, now)
  return { ...refunded, play: { ...refunded.play, orders: refunded.play.orders.filter((o) => o.id !== orderId) } }
}

/** The GM said yes or no. */
export function gmDecision(character: Character, orderId: string, approved: boolean, now = new Date()): Character {
  const order = character.play.orders.find((o) => o.id === orderId)
  if (!order) return character
  if (!approved) return cancelOrder(character, orderId, 'The GM said no', now)
  if (order.daysLeft === 0) return deliverOrder(character, orderId)
  return {
    ...character,
    play: {
      ...character.play,
      orders: character.play.orders.map((o) => (o.id === orderId ? { ...o, status: 'ordered' as const } : o)),
    },
  }
}

/** Days pass (downtime): orders on their way get closer, and those due arrive. */
export function passOrderDays(character: Character, days: number): { character: Character; arrived: string[] } {
  let c = character
  const arrived: string[] = []
  for (const o of character.play.orders) {
    // Orders still marked as waiting for the GM (that's no longer asked) are on their way too.
    if (o.daysLeft === null) continue
    if (o.daysLeft <= days) {
      c = deliverOrder(c, o.id)
      arrived.push(o.name)
    } else {
      c = {
        ...c,
        play: {
          ...c.play,
          orders: c.play.orders.map((x) => (x.id === o.id ? { ...x, daysLeft: o.daysLeft! - days } : x)),
        },
      }
    }
  }
  return { character: c, arrived }
}
