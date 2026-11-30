/**
 * Legwork, in our own words. What there is to find is graded by hits on the
 * Legwork Results table (Core Rulebook p. 50): 1 is basic background, 10 deep
 * secrets, and knowing a level means knowing everything below it.
 *
 * - Asking a contact (p. 51): the contact's Connection + Connection says how
 *   much they know; Influence + Charisma with their Loyalty as extra dice says
 *   how much they share for free. More levels cost about 100¥ each.
 * - Matrix Search (p. 183): Electronics + Intuition.
 */
import type { Character, Contact } from '../../model/character'
import { contactPool } from './contacts'
import { computeDerived } from './derived'
import { rollPool, type Roll } from './play'

/** What each number of hits means (paraphrased from the Legwork Results table). */
export const LEGWORK_LEVELS: Record<number, string> = {
  1: 'Basic background anyone could find',
  2: 'A few nuggets from a quick look',
  3: 'What someone in the field would know',
  4: 'Specialist knowledge, some gossip',
  5: 'Deep familiarity, behind-the-scenes',
  6: 'Secrets and hidden information',
  7: 'High-level information',
  8: 'Nearly everything, some deep secrets',
  9: 'Knowledge only a select few have',
  10: 'Secrets others actively hide',
}

export const COST_PER_EXTRA_LEVEL = 100

/** Electronics + Intuition; untrained it's Intuition − 1. */
export function matrixSearchPool(character: Character): number {
  const d = computeDerived(character)
  const electronics = character.skills.find((s) => s.skillId === 'electronics')
  return electronics ? electronics.rating + d.attributes.intuition : Math.max(0, d.attributes.intuition - 1)
}

export interface ContactLegwork {
  /** Connection + Connection: how much the contact knows. */
  knows: Roll
  /** Influence + Charisma + Loyalty: how much they share for free. */
  shares: Roll
  /** Levels the runner learns for free. */
  level: number
  /** Levels the contact knows but wants paying for. */
  forSale: number
}

export function askContact(character: Character, contact: Contact, random?: () => number): ContactLegwork {
  const knows = rollPool(contact.connection * 2, random)
  const shares = rollPool(contactPool(character, contact), random)
  const level = Math.min(knows.hits, shares.hits)
  return { knows, shares, level, forSale: Math.max(0, knows.hits - level) }
}

/** Reveal every level of a topic up to this many hits. */
export function revealUpTo<T extends { hits: number; revealed: boolean }>(tiers: T[], level: number): T[] {
  return tiers.map((t) => (t.hits <= level && !t.revealed ? { ...t, revealed: true } : t))
}

/** The highest level revealed so far (0 for none). */
export function revealedLevel(tiers: { hits: number; revealed: boolean }[]): number {
  return Math.max(0, ...tiers.filter((t) => t.revealed).map((t) => t.hits))
}
