import { describe, expect, it } from 'vitest'
import { CharacterSchema, GearSchema, SkillSchema, WeaponSchema } from '../../model/character'
import { changesSinceLastSession, compareSnapshots, describeChange, takeSnapshot } from './changes'
import { addLedgerEntry, endSession, startSession } from './play'

const runner = () =>
  CharacterSchema.parse({
    name: 'Testa',
    nuyen: 10000,
    karma: { available: 12, career: 30 },
    attributes: { agility: 4 },
    skills: [SkillSchema.parse({ skillId: 'firearms', rating: 3 })],
    weapons: [WeaponSchema.parse({ name: 'Ares Predator VI' })],
    gear: [GearSchema.parse({ name: 'Medkit', rating: 3, quantity: 1 })],
  })

describe('what changed', () => {
  it('compares numbers and counts repeated items', () => {
    const before = takeSnapshot(runner())
    const later = runner()
    later.attributes.agility = 5
    later.gear = [GearSchema.parse({ name: 'Medkit', rating: 3, quantity: 2 })]
    later.weapons = []
    const c = compareSnapshots(before, takeSnapshot(later))
    expect(c.ratings).toEqual([{ label: 'Agility', from: 4, to: 5 }])
    expect(c.added).toEqual(['Gear: Medkit 3'])
    expect(c.removed).toEqual(['Weapon: Ares Predator VI'])
    expect(c.money).toEqual([])
  })

  it('shows a new skill', () => {
    const later = runner()
    later.skills = [...later.skills, SkillSchema.parse({ skillId: 'stealth', rating: 1 })]
    expect(compareSnapshots(takeSnapshot(runner()), takeSnapshot(later)).ratings).toEqual([
      { label: 'Skill: Stealth', from: 0, to: 1 },
    ])
  })

  it('keeps a snapshot when a session ends, only on the newest record', () => {
    let c = endSession(startSession(runner(), 'One'), { clearStun: true, clearPhysical: false })
    c = endSession(startSession(c, 'Two'), { clearStun: true, clearPhysical: false })
    expect(c.sessions[0].snapshot).toBeUndefined()
    expect(c.sessions[1].snapshot?.values.Nuyen).toBe(10000)
    expect(changesSinceLastSession(c)?.changes.money).toEqual([])

    c = addLedgerEntry(c, { nuyen: -2500, karma: -5, note: 'Shopping' })
    const since = changesSinceLastSession(c)!
    expect(since.since.title).toBe('Two')
    expect(since.changes.money.map(describeChange)).toEqual(['Nuyen 10,000¥ → 7,500¥ (−2,500)', 'Karma 12 → 7 (−5)'])
  })

  it('has nothing to compare for older logs', () => {
    expect(changesSinceLastSession(runner())).toBeNull()
  })
})
