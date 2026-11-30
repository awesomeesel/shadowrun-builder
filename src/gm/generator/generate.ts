/**
 * One-click jobs and people for the GM. A generated run keeps its picks, so
 * any one part can be rolled again without changing the rest.
 *
 * Pay follows the Core Rulebook's guidance (p. 243): about 5,000¥ (a month of
 * Middle lifestyle) per runner for an ordinary job, less for a quick one, a
 * lot more for big, dangerous ones; 5–6 karma for finishing a run.
 */
import type { CampaignJob, CastMember } from '../../db/db'
import type { NpcEntry } from '../../rules/sr6/npc'
import { newJob } from '../jobRules'
import {
  ARCHETYPES,
  EMPLOYERS,
  FIRST_NAMES,
  HAGGLING,
  LAST_NAMES,
  LOOKS,
  MEETS,
  PLACES,
  QUIRKS,
  RUN_KINDS,
  STREET_NAMES,
  TWISTS,
  WANTS,
} from './tables'

type Random = () => number

const pick = <T>(list: readonly T[], random: Random): T => list[Math.floor(random() * list.length) % list.length]
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export const RUN_SCALES = [
  { id: 'street', label: 'Street job', hint: 'a quick night’s work', min: 2_000, max: 5_000, step: 500, karma: 4 },
  {
    id: 'standard',
    label: 'Standard run',
    hint: 'a real job, real danger',
    min: 5_000,
    max: 15_000,
    step: 1_000,
    karma: 5,
  },
  { id: 'big', label: 'Big score', hint: 'huge risk, huge pay', min: 20_000, max: 60_000, step: 5_000, karma: 6 },
] as const

export type RunScale = (typeof RUN_SCALES)[number]['id']
export const RUN_KIND_NAMES = Object.keys(RUN_KINDS)

export interface GeneratedNpc {
  first: string
  last: string
  street: string
  role: string
  look: string
  quirk: string
  want: string
  attitude: CastMember['attitude']
  /** Professional Rating for their stats. */
  rating: number
}

export interface GeneratedRun {
  scale: RunScale
  kind: string
  employer: string
  target: string
  place: string
  meet: string
  twist: string
  /** Index into the kind's objective sets, briefs and titles. */
  variant: number
  nuyen: number
  karma: number
  johnson: GeneratedNpc
  haggling: string
}

export type NpcPart = 'name' | 'street' | 'look' | 'quirk' | 'want'
export type RunPart = 'kind' | 'employer' | 'target' | 'place' | 'meet' | 'twist' | 'pay' | 'johnson' | 'variant'

/** Someone new: a role (random unless given), a name, a look, a quirk and what they want. */
export function generateNpc(random: Random = Math.random, role?: string): GeneratedNpc {
  const archetype = ARCHETYPES.find((a) => a.role === role) ?? pick(ARCHETYPES, random)
  return {
    first: pick(FIRST_NAMES, random),
    last: pick(LAST_NAMES, random),
    street: pick(STREET_NAMES, random),
    role: archetype.role,
    look: pick(LOOKS, random),
    quirk: pick(QUIRKS, random),
    want: pick(WANTS, random),
    attitude: archetype.attitude,
    rating: archetype.rating,
  }
}

export function rerollNpc(npc: GeneratedNpc, part: NpcPart, random: Random = Math.random): GeneratedNpc {
  switch (part) {
    case 'name':
      return { ...npc, first: pick(FIRST_NAMES, random), last: pick(LAST_NAMES, random) }
    case 'street':
      return { ...npc, street: pick(STREET_NAMES, random) }
    case 'look':
      return { ...npc, look: pick(LOOKS, random) }
    case 'quirk':
      return { ...npc, quirk: pick(QUIRKS, random) }
    case 'want':
      return { ...npc, want: pick(WANTS, random) }
  }
}

/** Johnsons and corp people go by their name; street people by their street name. */
export function npcName(npc: GeneratedNpc, withStreetName = !/johnson|corp|detective|journalist/i.test(npc.role)) {
  return withStreetName ? `${npc.first} “${npc.street}” ${npc.last}` : `${npc.first} ${npc.last}`
}

/**
 * Rough numbers for someone of this Professional Rating, for when no book
 * stat block is at hand. Our own estimates, not the books'.
 */
export function quickStats(rating: number): NonNullable<CastMember['custom']> {
  const r = Math.max(0, Math.min(6, Math.round(rating)))
  return {
    initiativeScore: 6 + r,
    initiativeDice: r >= 6 ? 3 : r >= 4 ? 2 : 1,
    defenseRating: 2 + r * 2,
    monitor: 9 + Math.ceil(r / 2),
    pool: 4 + r * 2,
  }
}

export function npcNotes(npc: GeneratedNpc, extra: string[] = []): string {
  return [`Looks: ${npc.look}.`, `Quirk: ${capitalize(npc.quirk)}.`, `Wants ${npc.want}.`, ...extra].join('\n')
}

/** A cast member from a generated person, with no stats, rough stats or a book stat block. */
export function npcToCast(
  npc: GeneratedNpc,
  stats: 'none' | 'quick' | 'book',
  book?: NpcEntry,
  overrides: Partial<CastMember> = {},
): CastMember {
  return {
    id: crypto.randomUUID(),
    name: npcName(npc),
    role: npc.role,
    attitude: npc.attitude,
    notes: npcNotes(npc),
    ...(stats === 'quick' ? { custom: quickStats(npc.rating) } : {}),
    ...(stats === 'book' && book ? { npc: book } : {}),
    updatedAt: new Date().toISOString(),
    ...overrides,
  }
}

function pay(scale: RunScale, random: Random) {
  const s = RUN_SCALES.find((x) => x.id === scale) ?? RUN_SCALES[1]
  const steps = Math.floor((s.max - s.min) / s.step)
  return { nuyen: s.min + Math.floor(random() * (steps + 1)) * s.step, karma: s.karma }
}

function johnsonFor(random: Random): GeneratedNpc {
  return generateNpc(random, 'Mr. Johnson')
}

export function generateRun(options: { scale: RunScale; kind?: string }, random: Random = Math.random): GeneratedRun {
  const kind = options.kind && RUN_KINDS[options.kind] ? options.kind : pick(RUN_KIND_NAMES, random)
  return {
    scale: options.scale,
    kind,
    employer: pick(EMPLOYERS, random).name,
    target: pick(RUN_KINDS[kind].targets, random),
    place: pick(PLACES, random),
    meet: pick(MEETS, random),
    twist: pick(TWISTS, random),
    variant: Math.floor(random() * 1000),
    ...pay(options.scale, random),
    johnson: johnsonFor(random),
    haggling: pick(HAGGLING, random),
  }
}

export function rerollRun(run: GeneratedRun, part: RunPart, random: Random = Math.random): GeneratedRun {
  switch (part) {
    case 'kind': {
      const others = RUN_KIND_NAMES.filter((k) => k !== run.kind)
      const kind = pick(others, random)
      return { ...run, kind, target: pick(RUN_KINDS[kind].targets, random), variant: Math.floor(random() * 1000) }
    }
    case 'employer':
      return { ...run, employer: pick(EMPLOYERS, random).name }
    case 'target':
      return { ...run, target: pick(RUN_KINDS[run.kind].targets, random) }
    case 'place':
      return { ...run, place: pick(PLACES, random) }
    case 'meet':
      return { ...run, meet: pick(MEETS, random) }
    case 'twist':
      return { ...run, twist: pick(TWISTS, random) }
    case 'pay':
      return { ...run, ...pay(run.scale, random) }
    case 'johnson':
      return { ...run, johnson: johnsonFor(random), haggling: pick(HAGGLING, random) }
    case 'variant':
      return { ...run, variant: run.variant + 1 }
  }
}

/** A different scale changes the pay. */
export function rescaleRun(run: GeneratedRun, scale: RunScale, random: Random = Math.random): GeneratedRun {
  return { ...run, scale, ...pay(scale, random) }
}

/** The run in words: title, brief and objectives. */
export function describeRun(run: GeneratedRun) {
  const k = RUN_KINDS[run.kind]
  const fill = (text: string) => text.replaceAll('{target}', run.target).replaceAll('{place}', run.place)
  return {
    title: k.title[run.variant % k.title.length],
    brief: capitalize(fill(k.brief[run.variant % k.brief.length])),
    objectives: k.objectives[run.variant % k.objectives.length].map((o) => capitalize(fill(o))),
  }
}

/** The job and its Johnson, ready to save to the campaign. */
export function runToJob(run: GeneratedRun): { job: CampaignJob; johnson: CastMember } {
  const { title, brief, objectives } = describeRun(run)
  const johnson = npcToCast(run.johnson, 'none', undefined, {
    role: `Mr. Johnson (${run.employer})`,
    notes: npcNotes(run.johnson, [`Meets at ${run.meet}.`, run.haggling]),
  })
  const job: CampaignJob = {
    ...newJob(),
    title,
    kind: run.kind,
    johnsonId: johnson.id,
    nuyen: run.nuyen,
    karma: run.karma,
    brief: `${brief}\n\nThe meet: ${run.meet}.`,
    twists: run.twist,
    objectives: objectives.map((text) => ({ id: crypto.randomUUID(), text, done: false })),
    legwork: legworkFor(run),
    // Generated jobs start hidden, so the GM can read and change them first.
    hidden: true,
  }
  return { job, johnson }
}

/** Two questions to dig into, with what more hits turn up; the deepest level hints at the twist. */
export function legworkFor(run: GeneratedRun): NonNullable<CampaignJob['legwork']> {
  const tier = (hits: number, text: string) => ({ id: crypto.randomUUID(), hits, text, revealed: false })
  const where = run.place.replace(/^(a|an|the) /i, '')
  return [
    {
      id: crypto.randomUUID(),
      question: `What's at the ${where}?`,
      tiers: [
        tier(1, `Public records and maps of the ${where}: who owns it and how to get there.`),
        tier(3, 'The guard shifts and the weak spot in the security.'),
        tier(5, `Something about ${run.target} nobody advertises.`),
      ],
    },
    {
      id: crypto.randomUUID(),
      question: 'Who is really behind the job?',
      tiers: [
        tier(2, `The money comes from ${run.employer}.`),
        tier(4, `${npcName(run.johnson)} has done jobs like this before, not all of them clean.`),
        tier(6, run.twist),
      ],
    },
  ]
}
