/**
 * "What changed since the last session": a small snapshot of the runner is
 * kept with each session record, and compared with the runner as they are now.
 */
import type { Character, SessionRecord } from '../../model/character'
import { ATTRIBUTE_IDS, ATTRIBUTE_LABELS } from './attributes'
import { computeDerived } from './derived'
import { SKILLS_BY_ID } from './skills'

export interface Snapshot {
  /** Numbers by label, e.g. { Nuyen: 12000, Agility: 5, 'Firearms': 4 }. */
  values: Record<string, number>
  /** Things owned or known, as labels like "Weapon: Ares Predator VI"; repeated items appear repeatedly. */
  items: string[]
}

/** Labels for the money group, the order they're shown in. */
const MONEY = ['Nuyen', 'Karma', 'Career karma']
const STANDING = ['Heat', 'Reputation', 'Essence', 'Physical damage', 'Stun damage']

export function takeSnapshot(character: Character): Snapshot {
  const d = computeDerived(character)
  const values: Record<string, number> = {
    Nuyen: character.nuyen,
    Karma: character.karma.available,
    'Career karma': character.karma.career,
    Heat: character.heat,
    Reputation: character.reputation,
    Essence: d.essence,
    'Physical damage': character.damage.physical,
    'Stun damage': character.damage.stun,
  }
  for (const a of ATTRIBUTE_IDS) {
    if ((a === 'magic' || a === 'resonance') && character.attributes[a] === 0) continue
    values[ATTRIBUTE_LABELS[a].name] = character.attributes[a]
  }
  for (const s of character.skills) values[`Skill: ${SKILLS_BY_ID.get(s.skillId)?.name ?? s.skillId}`] = s.rating
  for (const c of character.contacts) {
    if (!c.name) continue
    values[`${c.name}: Loyalty`] = c.loyalty
    values[`${c.name}: Connection`] = c.connection
  }
  if (character.initiateGrade) values['Initiate grade'] = character.initiateGrade
  if (character.submersionGrade) values['Submersion grade'] = character.submersionGrade

  const named = (prefix: string, list: { name: string }[], extra?: (x: never) => string) =>
    list.filter((x) => x.name.trim()).map((x) => `${prefix}: ${x.name.trim()}${extra ? extra(x as never) : ''}`)
  const rated = (r: number) => (r > 0 ? ` ${r}` : '')
  const items = [
    ...named('Weapon', character.weapons),
    ...character.gear
      .filter((g) => g.name.trim())
      .flatMap((g) =>
        Array.from({ length: Math.max(1, g.quantity) }, () => `Gear: ${g.name.trim()}${rated(g.rating)}`),
      ),
    ...named('Augmentation', character.augmentations, (a: { rating: number }) => rated(a.rating)),
    ...named('Quality', character.qualities, (q: { rating: number }) => (q.rating > 1 ? ` ${q.rating}` : '')),
    ...named('Spell', character.spells),
    ...named('Adept power', character.adeptPowers, (p: { level: number }) => rated(p.level)),
    ...named('Complex form', character.complexForms),
    ...named('Matrix device', character.matrixDevices),
    ...named('Program', character.programs),
    ...named('Vehicle', character.vehicles),
    ...named('Contact', character.contacts),
    ...named('Knowledge', character.knowledgeSkills),
    ...named('Language', character.languages),
    ...named('Lifestyle', character.lifestyles),
    ...character.skills
      .filter((s) => s.specialization)
      .map((s) => `Specialization: ${SKILLS_BY_ID.get(s.skillId)?.name ?? s.skillId} (${s.specialization})`),
    ...character.skills
      .filter((s) => s.expertise)
      .map((s) => `Expertise: ${SKILLS_BY_ID.get(s.skillId)?.name ?? s.skillId} (${s.expertise})`),
    ...character.metamagics.map((m) => `Metamagic: ${m}`),
    ...character.echoes.map((e) => `Echo: ${e}`),
  ]
  return { values, items }
}

export interface Change {
  label: string
  from: number
  to: number
}

export interface Changes {
  /** Nuyen and karma. */
  money: Change[]
  /** Heat, Reputation, Essence and damage. */
  standing: Change[]
  /** Attributes, skills, contacts' ratings. */
  ratings: Change[]
  added: string[]
  removed: string[]
}

/** Labels counted, so two of the same item compare correctly. */
function counts(items: string[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const i of items) m.set(i, (m.get(i) ?? 0) + 1)
  return m
}

export function compareSnapshots(before: Snapshot, after: Snapshot): Changes {
  const keys = new Set([...Object.keys(before.values), ...Object.keys(after.values)])
  const all: Change[] = []
  for (const label of keys) {
    const from = before.values[label] ?? 0
    const to = after.values[label] ?? 0
    // A skill, attribute or contact that's new or gone shows in the lists instead (or isn't interesting).
    if (!(label in before.values) || !(label in after.values)) {
      if (label.startsWith('Skill: ')) all.push({ label, from, to })
      continue
    }
    if (Math.abs(from - to) > 1e-9) all.push({ label, from, to })
  }
  const a = counts(after.items)
  const b = counts(before.items)
  const added: string[] = []
  const removed: string[] = []
  for (const [item, n] of a) for (let i = 0; i < n - (b.get(item) ?? 0); i++) added.push(item)
  for (const [item, n] of b) for (let i = 0; i < n - (a.get(item) ?? 0); i++) removed.push(item)
  const order = (list: string[]) => (c: Change) => list.indexOf(c.label)
  return {
    money: all.filter((c) => MONEY.includes(c.label)).sort((x, y) => order(MONEY)(x) - order(MONEY)(y)),
    standing: all.filter((c) => STANDING.includes(c.label)).sort((x, y) => order(STANDING)(x) - order(STANDING)(y)),
    ratings: all.filter((c) => !MONEY.includes(c.label) && !STANDING.includes(c.label)),
    added,
    removed,
  }
}

export function hasChanges(c: Changes): boolean {
  return c.money.length + c.standing.length + c.ratings.length + c.added.length + c.removed.length > 0
}

/** The last played session with a snapshot to compare against (downtime counts as "since"). */
export function lastSessionWithSnapshot(character: Character): SessionRecord | undefined {
  return [...character.sessions].reverse().find((s) => s.kind === 'session' && s.snapshot)
}

/** What changed since the last session ended, or null when there's nothing to compare with. */
export function changesSinceLastSession(character: Character): { since: SessionRecord; changes: Changes } | null {
  const since = lastSessionWithSnapshot(character)
  if (!since?.snapshot) return null
  return { since, changes: compareSnapshots(since.snapshot, takeSnapshot(character)) }
}

/** "Agility 4 → 5", "Nuyen 12,000 → 4,500¥ (−7,500)". */
export function describeChange(c: Change): string {
  const money = c.label === 'Nuyen'
  const fmt = (n: number) => (money ? `${n.toLocaleString()}¥` : String(Math.round(n * 100) / 100))
  const diff = Math.round((c.to - c.from) * 100) / 100
  const signed = `${diff > 0 ? '+' : '−'}${money ? Math.abs(diff).toLocaleString() : Math.abs(diff)}`
  return `${c.label} ${fmt(c.from)} → ${fmt(c.to)} (${signed})`
}
