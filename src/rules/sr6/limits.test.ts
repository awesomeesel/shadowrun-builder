import { describe, expect, it } from 'vitest'
import { CharacterSchema, QualitySchema } from '../../model/character'
import { raiseAttribute } from './advancement'
import { exceptionalAttributes, naturalMaximum, unnamedExceptional } from './limits'

describe('attribute maximums', () => {
  it('uses the metatype maximum', () => {
    const elf = CharacterSchema.parse({ metatype: 'elf' })
    expect(naturalMaximum(elf, 'agility')).toBe(7)
    expect(naturalMaximum(elf, 'body')).toBe(6)
    expect(naturalMaximum(CharacterSchema.parse({ metatype: 'human' }), 'edge')).toBe(7)
  })

  it('adds 1 for Exceptional Attribute, never above 10', () => {
    const troll = CharacterSchema.parse({
      metatype: 'troll',
      qualities: [QualitySchema.parse({ name: 'Exceptional Attribute (Strength)', kind: 'positive', karma: 12 })],
    })
    expect(exceptionalAttributes(troll)).toEqual(['strength'])
    expect(naturalMaximum(troll, 'strength')).toBe(10)
    const elf = CharacterSchema.parse({
      metatype: 'elf',
      qualities: [QualitySchema.parse({ name: 'Exceptional', notes: 'Charisma', kind: 'positive' })],
    })
    expect(naturalMaximum(elf, 'charisma')).toBe(9)
    expect(unnamedExceptional(elf)).toBe(0)
    expect(
      unnamedExceptional(
        CharacterSchema.parse({
          qualities: [QualitySchema.parse({ name: 'Exceptional Attribute', kind: 'positive' })],
        }),
      ),
    ).toBe(1)
  })

  it('lets initiation and submersion raise Magic and Resonance above 6', () => {
    const mage = CharacterSchema.parse({ attributes: { magic: 6 }, initiateGrade: 2 })
    expect(naturalMaximum(mage, 'magic')).toBe(8)
    expect(raiseAttribute({ ...mage, karma: { available: 100, career: 100 } }, 'magic').blocked).toBeUndefined()
  })

  it('lets the karma shop raise to the new maximum, and says how to go further', () => {
    const base = { attributes: { agility: 7 }, karma: { available: 100, career: 100 } }
    const elf = CharacterSchema.parse({ metatype: 'elf', ...base })
    expect(raiseAttribute(elf, 'agility').blocked).toMatch(/maximum \(7\).*Exceptional Attribute/)
    const exceptional = CharacterSchema.parse({
      metatype: 'elf',
      ...base,
      qualities: [QualitySchema.parse({ name: 'Exceptional Attribute (Agility)', kind: 'positive' })],
    })
    expect(raiseAttribute(exceptional, 'agility').blocked).toBeUndefined()
  })
})
