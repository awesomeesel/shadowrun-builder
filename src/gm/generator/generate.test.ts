import { describe, expect, it } from 'vitest'
import {
  describeRun,
  generateNpc,
  generateRun,
  npcName,
  npcToCast,
  quickStats,
  RUN_KIND_NAMES,
  RUN_SCALES,
  rerollNpc,
  rerollRun,
  rescaleRun,
  runToJob,
} from './generate'

/** A repeatable random sequence. */
function seeded(seed = 1) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

describe('run generator', () => {
  it('makes a complete job with no placeholders left', () => {
    for (let seed = 1; seed < 200; seed++) {
      const run = generateRun({ scale: 'standard' }, seeded(seed))
      const { title, brief, objectives } = describeRun(run)
      const text = [title, brief, ...objectives].join(' ')
      expect(text).not.toMatch(/[{}]/)
      expect(objectives.length).toBeGreaterThanOrEqual(3)
      expect(brief.charAt(0)).toBe(brief.charAt(0).toUpperCase())
      expect(run.nuyen % 1000).toBe(0)
      expect(run.nuyen).toBeGreaterThanOrEqual(5000)
      expect(run.nuyen).toBeLessThanOrEqual(15000)
    }
  })

  it('keeps pay inside each scale', () => {
    for (const scale of RUN_SCALES) {
      for (let seed = 1; seed < 50; seed++) {
        const run = generateRun({ scale: scale.id }, seeded(seed))
        expect(run.nuyen).toBeGreaterThanOrEqual(scale.min)
        expect(run.nuyen).toBeLessThanOrEqual(scale.max)
        expect(run.karma).toBe(scale.karma)
      }
    }
    const run = generateRun({ scale: 'street' }, seeded(3))
    expect(rescaleRun(run, 'big', seeded(4)).nuyen).toBeGreaterThanOrEqual(20000)
  })

  it('uses the asked-for kind and rerolls one part at a time', () => {
    const run = generateRun({ scale: 'standard', kind: 'Extraction' }, seeded(7))
    expect(run.kind).toBe('Extraction')
    const twist = rerollRun(run, 'twist', seeded(99))
    expect({ ...twist, twist: run.twist }).toEqual(run)
    const kind = rerollRun(run, 'kind', seeded(5))
    expect(kind.kind).not.toBe('Extraction')
    expect(RUN_KIND_NAMES).toContain(kind.kind)
    expect(kind.employer).toBe(run.employer)
  })

  it('turns into a hidden job with a Johnson in the cast', () => {
    const run = generateRun({ scale: 'big', kind: 'Heist' }, seeded(11))
    const { job, johnson } = runToJob(run)
    expect(job).toMatchObject({ kind: 'Heist', hidden: true, johnsonId: johnson.id, twists: run.twist })
    expect(job.objectives).toHaveLength(3)
    expect(job.brief).toContain(run.meet)
    expect(johnson.role).toBe(`Mr. Johnson (${run.employer})`)
    expect(johnson.notes).toContain(run.haggling)
    expect(johnson.name).not.toContain('“')
  })
})

describe('quick NPC', () => {
  it('makes people of a chosen role and rerolls single parts', () => {
    const npc = generateNpc(seeded(2), 'Ganger')
    expect(npc).toMatchObject({ role: 'Ganger', attitude: 'enemy', rating: 1 })
    expect(npcName(npc)).toContain(`“${npc.street}”`)
    const looks = rerollNpc(npc, 'look', seeded(40))
    expect({ ...looks, look: npc.look }).toEqual(npc)
  })

  it('gives rough stats that grow with Professional Rating', () => {
    expect(quickStats(0)).toEqual({ initiativeScore: 6, initiativeDice: 1, defenseRating: 2, monitor: 9, pool: 4 })
    expect(quickStats(6)).toEqual({ initiativeScore: 12, initiativeDice: 3, defenseRating: 14, monitor: 12, pool: 16 })
    expect(quickStats(9)).toEqual(quickStats(6))
  })

  it('becomes a cast member with the stats asked for', () => {
    const npc = generateNpc(seeded(8), 'Corp security officer')
    expect(npcToCast(npc, 'none').custom).toBeUndefined()
    expect(npcToCast(npc, 'quick').custom).toEqual(quickStats(3))
    const member = npcToCast(npc, 'quick')
    expect(member.name).toBe(`${npc.first} ${npc.last}`)
    expect(member.notes).toContain(npc.look)
  })
})
