import { describe, expect, it } from 'vitest'
import { CharacterSchema } from '../../model/character'
import { convertKarma, DEFAULT_KARMA_RATE, removeLedgerEntry } from './play'

const runner = () => CharacterSchema.parse({ nuyen: 5000, karma: { available: 4, career: 20 } })

describe('swapping karma and nuyen', () => {
  it('turns karma into nuyen at 2,000 a karma by default', () => {
    const c = convertKarma(runner(), 'toNuyen', 2)
    expect(DEFAULT_KARMA_RATE).toBe(2000)
    expect(c.nuyen).toBe(9000)
    expect(c.karma).toEqual({ available: 2, career: 20 })
    expect(c.ledger.at(-1)?.note).toBe('Swapped 2 karma for 4,000¥')
  })

  it('buys karma with nuyen at the campaign’s rate, counting it as earned', () => {
    const c = convertKarma(runner(), 'toKarma', 2, 2500)
    expect(c.nuyen).toBe(0)
    expect(c.karma).toEqual({ available: 6, career: 22 })
  })

  it('refuses more than the runner has, and undoes in one step', () => {
    const poor = runner()
    expect(convertKarma(poor, 'toNuyen', 5)).toBe(poor)
    expect(convertKarma(poor, 'toKarma', 3)).toBe(poor)
    const c = convertKarma(runner(), 'toNuyen', 1)
    const undone = removeLedgerEntry(c, c.ledger.at(-1)!.id)
    expect(undone.nuyen).toBe(5000)
    expect(undone.karma).toEqual({ available: 4, career: 20 })
  })
})
