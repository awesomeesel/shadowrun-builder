import { describe, expect, it } from 'vitest'
import { CharacterSchema, GearSchema, WeaponSchema } from '../../model/character'
import { applyDowntime, emptyPlan } from './downtime'
import {
  cancelOrder,
  contactQuote,
  deliverOrder,
  gmDecision,
  licenseCheck,
  parseAvailability,
  passOrderDays,
  placeOrder,
  rushTest,
  stepsNeeded,
  storeQuote,
} from './shopping'

const dice = (...values: number[]) => {
  let i = 0
  return () => (values[i++ % values.length] - 1) / 6 + 0.01
}

describe('availability', () => {
  it('reads the ways the books print it', () => {
    expect(parseAvailability('4')).toEqual({ rating: 4, legality: '' })
    expect(parseAvailability('3(L)')).toEqual({ rating: 3, legality: 'L' })
    expect(parseAvailability('6 (I)')).toEqual({ rating: 6, legality: 'I' })
    expect(parseAvailability('Rating', 4)).toEqual({ rating: 4, legality: '' })
    expect(parseAvailability('Rating/2(L)', 5)).toEqual({ rating: 3, legality: 'L' })
    expect(parseAvailability('(Rating+2)I', 3)).toEqual({ rating: 5, legality: 'I' })
    expect(parseAvailability('—')).toBeNull()
    expect(parseAvailability('special')).toBeNull()
  })
})

describe('prices', () => {
  it('ships from a shop in Availability days, faster for 10% more', () => {
    const q = storeQuote({ cost: 1000, availability: { rating: 4, legality: '' }, expedite: 1, hasLicense: false })
    expect(q).toMatchObject({ ok: true, price: 1100, days: 2 })
    expect(
      storeQuote({ cost: 1000, availability: { rating: 3, legality: 'L' }, expedite: 0, hasLicense: false }).ok,
    ).toBe(false)
    expect(
      storeQuote({ cost: 1000, availability: { rating: 3, legality: 'I' }, expedite: 0, hasLicense: true }).ok,
    ).toBe(false)
  })

  it('lets a contact find what is below their Connection, more for more money', () => {
    expect(stepsNeeded(3, 2)).toBe(0)
    expect(stepsNeeded(3, 4)).toBe(2)
    const base = { cost: 1000, connection: 3, loyalty: 2, heat: 0, finderFee: false }
    expect(contactQuote({ ...base, availability: { rating: 3, legality: '' }, extraSteps: 0 }).ok).toBe(false)
    const q = contactQuote({ ...base, availability: { rating: 4, legality: 'I' }, extraSteps: 2 })
    expect(q).toMatchObject({ ok: true, price: 2000, days: null })
  })

  it('works the Skeev example: Heat over Loyalty and a stretch (SWC p. 194)', () => {
    // Connection 3, Loyalty 4, Heat 6: +20% for Heat, +100% to reach Availability 4.
    const q = contactQuote({
      cost: 16000,
      availability: { rating: 4, legality: 'L' },
      connection: 3,
      loyalty: 4,
      heat: 6,
      extraSteps: 2,
      finderFee: false,
    })
    expect(q.price).toBe(16000 + 16000 + 3200)
  })

  it('charges for a rush and a finder’s fee', () => {
    const q = contactQuote({
      cost: 1000,
      availability: { rating: 2, legality: '' },
      connection: 4,
      loyalty: 4,
      heat: 2,
      extraSteps: 0,
      finderFee: true,
      rush: { extraDice: 2 },
    })
    expect(q).toMatchObject({ ok: true, price: 1000 + 500 + 200 + 100, days: 0 })
  })
})

describe('rolls', () => {
  it('needs more license hits than the Availability rolls', () => {
    expect(licenseCheck(2, 2, dice(5, 6, 1, 1)).passed).toBe(true)
    expect(licenseCheck(2, 2, dice(5, 1, 5, 1)).passed).toBe(false)
  })

  it('rushes with Connection twice plus bought dice', () => {
    const r = rushTest(3, 1, 2, dice(5, 5, 1, 1, 1, 1, 1))
    expect(r.roll.pool).toBe(7)
    expect(r.passed).toBe(true)
  })
})

describe('orders', () => {
  const runner = () => CharacterSchema.parse({ nuyen: 5000 })
  const medkit = GearSchema.parse({ name: 'Medkit', rating: 3, cost: 750 })
  const order = {
    name: 'Medkit',
    list: 'gear',
    item: medkit,
    cost: 750,
    availability: 2,
    legality: '' as const,
    via: 'Shop / Matrix',
    daysLeft: 2,
    status: 'ordered' as const,
    breakdown: '',
  }

  it('pays now and delivers later, or at once when it is here today', () => {
    const c = placeOrder(runner(), order)
    expect(c.nuyen).toBe(4250)
    expect(c.gear).toHaveLength(0)
    expect(c.play.orders).toHaveLength(1)
    const done = deliverOrder(c, c.play.orders[0].id)
    expect(done.gear.map((g) => g.name)).toEqual(['Medkit'])
    expect(done.play.orders).toEqual([])
    expect(placeOrder(runner(), { ...order, daysLeft: 0 }).gear).toHaveLength(1)
  })

  it('refunds a cancelled order or a GM no, and delivers on a GM yes', () => {
    const asked = placeOrder(runner(), { ...order, status: 'asking-gm', daysLeft: 0 })
    const id = asked.play.orders[0].id
    expect(cancelOrder(asked, id).nuyen).toBe(5000)
    const no = gmDecision(asked, id, false)
    expect(no.nuyen).toBe(5000)
    expect(no.ledger.at(-1)?.note).toBe('The GM said no: Medkit')
    expect(gmDecision(asked, id, true).gear).toHaveLength(1)
    const later = placeOrder(runner(), { ...order, status: 'asking-gm' })
    expect(gmDecision(later, later.play.orders[0].id, true).play.orders[0].status).toBe('ordered')
  })

  it('treats orders left waiting for the GM (no longer asked) as on their way', () => {
    const stuck = placeOrder(runner(), { ...order, status: 'asking-gm', daysLeft: 2 })
    const { character, arrived } = passOrderDays(stuck, 2)
    expect(arrived).toEqual(['Medkit'])
    expect(character.gear.map((g) => g.name)).toEqual(['Medkit'])
  })

  it('arrives as downtime passes', () => {
    const weapon = WeaponSchema.parse({ name: 'Ares Predator VI', cost: 750 })
    let c = placeOrder(runner(), order)
    c = placeOrder(c, { ...order, name: 'Predator', list: 'weapons', item: weapon, daysLeft: 5 })
    const step = passOrderDays(c, 3)
    expect(step.arrived).toEqual(['Medkit'])
    expect(step.character.play.orders[0].daysLeft).toBe(2)
    const after = applyDowntime(step.character, emptyPlan(7))
    expect(after.weapons.map((w) => w.name)).toEqual(['Ares Predator VI'])
    expect(after.sessions.at(-1)?.notes).toBe('Arrived: Predator.')
  })
})
