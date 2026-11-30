/**
 * SINs in play, in our own words: which identity the runner is using, and
 * whether one is flagged or burned. At Heat 10 the team's lowest-rated SIN is
 * burned, marked as criminal and setting off alerts when used (Core Rulebook
 * p. 236); a license on a burned SIN is no good either.
 */
import type { Character, License, Sin } from '../../model/character'

export const SIN_STATUSES: { id: Sin['status']; label: string; tone: string; hint: string }[] = [
  { id: 'clean', label: 'Clean', tone: 'text-accent', hint: 'Nobody is looking for it' },
  { id: 'flagged', label: 'Flagged', tone: 'text-amber', hint: 'Wanted or under watch: using it is a risk' },
  { id: 'burned', label: 'Burned', tone: 'text-danger', hint: 'Marked criminal; sets off alerts when used (CRB p. 236)' },
]

/** Heat at which the lowest-rated SIN burns (CRB p. 236). */
export const BURN_HEAT = 10

/** Licenses registered to this SIN. */
export function licensesOn(character: Character, sin: Sin): License[] {
  const name = sin.name.trim().toLowerCase()
  return character.licenses.filter((l) => name && l.sin.trim().toLowerCase() === name)
}

/** Whether a license can still be used: not on a burned SIN. */
export function licenseUsable(character: Character, license: License): boolean {
  const sin = character.sins.find((s) => s.name.trim().toLowerCase() === license.sin.trim().toLowerCase())
  return !sin || sin.status !== 'burned'
}

/** The lowest-rated SIN that isn't burned yet (real SINs, rating 0, aren't fake IDs and are left alone). */
export function sinToBurn(character: Character): Sin | undefined {
  return [...character.sins]
    .filter((s) => s.status !== 'burned' && s.rating > 0)
    .sort((a, b) => a.rating - b.rating)[0]
}

export function setSin(character: Character, id: string, change: Partial<Sin>): Character {
  return {
    ...character,
    sins: character.sins.map((s) =>
      s.id === id ? { ...s, ...change } : change.inUse ? { ...s, inUse: false } : s,
    ),
  }
}
