/**
 * How high a character's natural (unaugmented) attribute may go, in our own
 * words. The range is 1–6, changed by metatype and qualities (Core Rulebook
 * pp. 63–64), whether the points come from creation or karma:
 *
 * - The metatype's maximum (Metatype Attributes table, p. 64).
 * - Exceptional Attribute (p. 71): +1 to one Physical or Mental attribute's
 *   maximum, never above 10.
 * - Initiation and submersion: Magic or Resonance up to 6 + grade.
 *
 * Augmentations raise the augmented value (up to +4), not this one.
 */
import type { Character } from '../../model/character'
import { ATTRIBUTE_LABELS, MENTAL_ATTRIBUTES, PHYSICAL_ATTRIBUTES, type AttributeId } from './attributes'
import { gradeEffects } from './initiation'
import { attributeMaximum } from './metatypes'

const PHYSICAL_OR_MENTAL: readonly AttributeId[] = [...PHYSICAL_ATTRIBUTES, ...MENTAL_ATTRIBUTES]

/**
 * The attribute an Exceptional Attribute quality is for, from its name or
 * notes: "Exceptional Attribute (Agility)", "Exceptional (Body)", "Exceptional Charisma".
 */
export function exceptionalAttributes(character: Character): AttributeId[] {
  const found: AttributeId[] = []
  for (const q of character.qualities) {
    if (q.kind !== 'positive' || !/^exceptional\b/i.test(q.name.trim())) continue
    const text = `${q.name} ${q.notes}`.toLowerCase()
    const attribute = PHYSICAL_OR_MENTAL.find(
      (a) =>
        text.includes(ATTRIBUTE_LABELS[a].name.toLowerCase()) ||
        new RegExp(`\\b${ATTRIBUTE_LABELS[a].short.toLowerCase()}\\b`).test(text),
    )
    if (attribute && !found.includes(attribute)) found.push(attribute)
  }
  return found
}

/** The highest natural rating this character may have in an attribute. */
export function naturalMaximum(character: Character, attribute: AttributeId): number {
  if (attribute === 'magic') return gradeEffects(character).maxMagic
  if (attribute === 'resonance') return gradeEffects(character).maxResonance
  const base = attributeMaximum(character.metatype, attribute)
  return exceptionalAttributes(character).includes(attribute) ? Math.min(10, base + 1) : base
}

/** Why the maximum is what it is, for a hint: "Elf 7 + Exceptional Attribute". */
export function maximumReason(character: Character, attribute: AttributeId): string {
  if (attribute === 'magic' && character.initiateGrade) return `6 + initiate grade ${character.initiateGrade}`
  if (attribute === 'resonance' && character.submersionGrade) return `6 + submersion grade ${character.submersionGrade}`
  if (exceptionalAttributes(character).includes(attribute)) return 'metatype maximum + Exceptional Attribute'
  return 'metatype maximum'
}

/** Exceptional Attribute qualities that don't say which attribute they're for. */
export function unnamedExceptional(character: Character): number {
  return character.qualities.filter((q) => {
    if (q.kind !== 'positive' || !/^exceptional\b/i.test(q.name.trim())) return false
    const text = `${q.name} ${q.notes}`.toLowerCase()
    return !PHYSICAL_OR_MENTAL.some((a) => text.includes(ATTRIBUTE_LABELS[a].name.toLowerCase()))
  }).length
}
