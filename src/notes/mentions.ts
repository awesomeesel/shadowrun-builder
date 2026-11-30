/**
 * @-names in notes: "@Mama Yu", "@Tacoma docks", "@Rook". Writing @ before a
 * name puts it in a register of everyone and everything mentioned, with the
 * lines it came up in, so the next time the name is written the old notes are
 * right there. Nothing extra is stored: the register is read from the notes.
 */

/** Something the app already knows by name, for suggestions and the register. */
export interface KnownName {
  name: string
  kind: 'contact' | 'cast' | 'runner' | 'johnson'
  /** A short line about them: "Fixer · Connection 3, Loyalty 4". */
  info?: string
}

/** A piece of writing the register reads. */
export interface NoteSource {
  /** Where it's from: "Session 3", "Contact: Mama Yu", "Campaign notes". */
  where: string
  /** When, if known (ISO). */
  date?: string
  text: string
}

export interface Mention {
  /** The name as the register knows it. */
  name: string
  start: number
  /** Index just after the name. */
  end: number
}

export interface RegisterEntry {
  /** Lower-case name, the register's key. */
  key: string
  name: string
  known?: KnownName
  /** Newest first. */
  mentions: { where: string; date?: string; line: string }[]
}

const WORD = /[\p{L}\p{N}_'’-]/u
/** Trailing punctuation that isn't part of a name typed after @. */
const TRAILING = /[.,!?:;'’)\]"-]+$/

/** All @-names in a text, matching known names (which may have spaces) before single words. */
export function findMentions(text: string, known: string[] = []): Mention[] {
  const names = [...new Set(known.filter((n) => n.trim()))].sort((a, b) => b.length - a.length)
  const lower = text.toLowerCase()
  const found: Mention[] = []
  for (let i = text.indexOf('@'); i !== -1; i = text.indexOf('@', i + 1)) {
    // Not part of a word before it, like an e-mail address.
    if (i > 0 && WORD.test(text[i - 1])) continue
    const from = i + 1
    const match = names.find((n) => {
      if (!lower.startsWith(n.toLowerCase(), from)) return false
      const next = text[from + n.length]
      return next === undefined || !WORD.test(next)
    })
    if (match) {
      found.push({ name: match, start: i, end: from + match.length })
      continue
    }
    let end = from
    while (end < text.length && WORD.test(text[end])) end++
    // A new name of several words: following words that start with a capital ("@Lone Star", up to four words).
    for (let extra = 0; extra < 3; extra++) {
      const next = /^ (\p{Lu}[\p{L}\p{N}_'’-]*)/u.exec(text.slice(end))
      if (!next || /[.,!?:;]$/.test(text.slice(from, end))) break
      end += next[0].length
    }
    const word = text.slice(from, end).replace(TRAILING, '')
    if (word.length >= 2) found.push({ name: word, start: i, end: from + word.length })
  }
  return found
}

/** The line around a position, trimmed to a readable length. */
function lineAround(text: string, at: number, max = 160): string {
  const start = text.lastIndexOf('\n', at - 1) + 1
  const endAt = text.indexOf('\n', at)
  const line = text.slice(start, endAt === -1 ? undefined : endAt).trim()
  return line.length > max ? `${line.slice(0, max - 1)}…` : line
}

/**
 * Everyone and everything mentioned with @ across the notes, with the lines
 * they came up in, plus the known names (contacts, cast…) even before they're
 * mentioned.
 */
export function buildRegister(sources: NoteSource[], known: KnownName[]): RegisterEntry[] {
  const byKey = new Map<string, RegisterEntry>()
  const knownByKey = new Map(known.map((k) => [k.name.trim().toLowerCase(), k]))
  const entry = (name: string) => {
    const key = name.trim().toLowerCase()
    let e = byKey.get(key)
    if (!e) {
      const k = knownByKey.get(key)
      e = { key, name: k?.name ?? name.trim(), known: k, mentions: [] }
      byKey.set(key, e)
    }
    return e
  }
  const names = known.map((k) => k.name)
  // Names mentioned anywhere count as known everywhere, so "@Rook Station" is matched in full later on.
  for (const s of sources) for (const m of findMentions(s.text, names)) names.push(m.name)
  for (const s of sources) {
    const seen = new Set<string>()
    for (const m of findMentions(s.text, names)) {
      const line = lineAround(s.text, m.start)
      const e = entry(m.name)
      const id = `${e.key}|${line}`
      if (seen.has(id)) continue
      seen.add(id)
      e.mentions.push({ where: s.where, date: s.date, line })
    }
  }
  for (const k of known) entry(k.name)
  for (const e of byKey.values()) e.mentions.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
  return [...byKey.values()].sort(
    (a, b) => (b.mentions[0]?.date ?? '').localeCompare(a.mentions[0]?.date ?? '') || a.name.localeCompare(b.name),
  )
}

/** The "@query" being typed just before the cursor, or null. */
export function typingMention(text: string, cursor: number): { query: string; start: number } | null {
  const before = text.slice(0, cursor)
  const at = before.lastIndexOf('@')
  if (at === -1) return null
  if (at > 0 && WORD.test(before[at - 1])) return null
  const query = before.slice(at + 1)
  if (query.length > 40 || /[\n@]/.test(query) || /\s{2}/.test(query)) return null
  return { query, start: at }
}

/** Suggestions for what's being typed: names starting with it first, then containing it. */
export function suggest(names: string[], query: string, limit = 6): string[] {
  const q = query.trim().toLowerCase()
  const unique = [...new Set(names.filter((n) => n.trim()))]
  if (!q) return unique.slice(0, limit)
  const starts = unique.filter((n) => n.toLowerCase().startsWith(q))
  const words = unique.filter(
    (n) =>
      !starts.includes(n) &&
      n
        .toLowerCase()
        .split(/\s+/)
        .some((w) => w.startsWith(q)),
  )
  const contains = unique.filter((n) => !starts.includes(n) && !words.includes(n) && n.toLowerCase().includes(q))
  return [...starts, ...words, ...contains].slice(0, limit)
}
