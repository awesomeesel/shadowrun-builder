import { describe, expect, it } from 'vitest'
import { CharacterSchema, ContactSchema, SkillSchema } from '../../model/character'
import { newJob } from '../../gm/jobRules'
import { playerJobs } from '../../share/jobBoard'
import { generateRun, legworkFor } from '../../gm/generator/generate'
import { askContact, matrixSearchPool, revealedLevel, revealUpTo } from './legwork'

const dice = (...values: number[]) => {
  let i = 0
  return () => (values[i++ % values.length] - 1) / 6 + 0.01
}

describe('legwork', () => {
  it('learns what the contact both knows and is willing to share', () => {
    const runner = CharacterSchema.parse({ attributes: { charisma: 2 } })
    const contact = ContactSchema.parse({ name: 'Mama Yu', connection: 2, loyalty: 1 })
    // Connection ×2 = 4 dice: 3 hits; Charisma 2 − 1 untrained + Loyalty 1 = 2 dice: 1 hit.
    const result = askContact(runner, contact, dice(5, 6, 5, 1, 6, 1))
    expect(result.knows.hits).toBe(3)
    expect(result.shares.pool).toBe(2)
    expect(result.level).toBe(1)
    expect(result.forSale).toBe(2)
  })

  it('searches the Matrix with Electronics + Intuition', () => {
    const decker = CharacterSchema.parse({
      attributes: { intuition: 4 },
      skills: [SkillSchema.parse({ skillId: 'electronics', rating: 3 })],
    })
    expect(matrixSearchPool(decker)).toBe(7)
    expect(matrixSearchPool(CharacterSchema.parse({ attributes: { intuition: 4 } }))).toBe(3)
  })

  it('reveals every level up to the hits, and players only ever see revealed ones', () => {
    const tiers = [
      { id: 'a', hits: 1, text: 'Owned by a shell company', revealed: false },
      { id: 'b', hits: 3, text: 'Guards change at 2 a.m.', revealed: false },
      { id: 'c', hits: 6, text: 'The Johnson sells them out', revealed: false },
    ]
    const shown = revealUpTo(tiers, 3)
    expect(shown.map((t) => t.revealed)).toEqual([true, true, false])
    expect(revealedLevel(shown)).toBe(3)
    const job = { ...newJob(), legwork: [{ id: 'q', question: 'Who owns the warehouse?', tiers: shown }] }
    const [seen] = playerJobs({ jobs: [job], cast: [] })
    expect(seen.legwork).toEqual([
      {
        id: 'q',
        question: 'Who owns the warehouse?',
        tiers: [
          { hits: 1, text: 'Owned by a shell company' },
          { hits: 3, text: 'Guards change at 2 a.m.' },
        ],
        hidden: 1,
      },
    ])
    expect(JSON.stringify(seen)).not.toContain('sells them out')
  })

  it('gives generated jobs questions to dig into, the twist at the deepest level', () => {
    const run = generateRun({ scale: 'standard' }, dice(2, 4, 6, 1, 3, 5))
    const topics = legworkFor(run)
    expect(topics).toHaveLength(2)
    expect(topics[1].tiers.at(-1)).toMatchObject({ hits: 6, text: run.twist, revealed: false })
  })
})
