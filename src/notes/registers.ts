/**
 * What the two registers read. A player's register is per runner: their
 * session notes and log, contact notes and the runner's own notes, with their
 * contacts, teammates and the Johnsons they've met as known names. The GM's
 * is per campaign: campaign notes, the cast, the run log and the jobs.
 */
import type { Campaign, PlayerJob, SharedSheet } from '../db/db'
import type { Character } from '../model/character'
import { METATYPES } from '../rules/sr6/metatypes'
import type { KnownName, NoteSource } from './mentions'

export function runnerRegister(
  character: Character,
  teammates: Character[] = [],
  jobs: PlayerJob[] = [],
): { sources: NoteSource[]; known: KnownName[] } {
  const session = character.play.session
  const sources: NoteSource[] = [
    ...(session ? [{ where: session.title || 'This session', date: session.startedAt, text: session.notes }] : []),
    ...character.sessions.map((s) => ({ where: s.title || 'Session', date: s.startedAt, text: s.notes })),
    ...character.contacts.map((c) => ({ where: `Contact: ${c.name || 'unnamed'}`, text: c.notes })),
    { where: 'Notes', text: character.notes },
  ].filter((s) => s.text.includes('@'))
  const known: KnownName[] = [
    ...character.contacts
      .filter((c) => c.name.trim())
      .map((c) => ({
        name: c.name.trim(),
        kind: 'contact' as const,
        info: [c.role, `Connection ${c.connection}, Loyalty ${c.loyalty}`].filter(Boolean).join(' · '),
      })),
    ...teammates
      .filter((t) => t.id !== character.id && t.name.trim())
      .map((t) => ({
        name: t.name.trim(),
        kind: 'runner' as const,
        info: [METATYPES[t.metatype].name, t.concept].filter(Boolean).join(' · '),
      })),
    ...jobs
      .filter((j) => j.johnson.trim())
      .map((j) => ({ name: j.johnson.trim(), kind: 'johnson' as const, info: `Mr. Johnson · ${j.title}` })),
  ]
  return { sources, known: dedupe(known) }
}

export function campaignRegister(
  campaign: Campaign,
  runners: SharedSheet[] = [],
): { sources: NoteSource[]; known: KnownName[] } {
  const sources: NoteSource[] = [
    { where: 'Campaign notes', text: campaign.notes ?? '' },
    ...(campaign.cast ?? []).map((m) => ({ where: `Cast: ${m.name}`, date: m.updatedAt, text: m.notes })),
    ...(campaign.runs ?? []).map((r) => ({ where: r.title || 'Run', date: r.date, text: r.notes })),
    ...(campaign.jobs ?? []).map((j) => ({
      where: `Job: ${j.title || 'untitled'}`,
      date: j.updatedAt,
      text: `${j.brief}\n${j.twists}`,
    })),
  ].filter((s) => s.text.includes('@'))
  const known: KnownName[] = [
    ...(campaign.cast ?? [])
      .filter((m) => m.name.trim())
      .map((m) => ({
        name: m.name.trim(),
        kind: 'cast' as const,
        info: [m.role, { ally: 'Ally', neutral: 'Neutral', enemy: 'Enemy' }[m.attitude]].filter(Boolean).join(' · '),
      })),
    ...runners
      .filter((s) => s.character.name.trim())
      .map((s) => ({
        name: s.character.name.trim(),
        kind: 'runner' as const,
        info: [METATYPES[s.character.metatype].name, s.character.concept].filter(Boolean).join(' · '),
      })),
  ]
  return { sources, known: dedupe(known) }
}

function dedupe(known: KnownName[]): KnownName[] {
  const seen = new Set<string>()
  return known.filter((k) => {
    const key = k.name.toLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
