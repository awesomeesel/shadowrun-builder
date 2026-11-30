import type { RegisterEntry } from './mentions'

/** The colour @-names are written in: a dark red. */
export const MENTION_CLASS = 'rounded-sm bg-[#5a1010]/50 text-[#ff6b6b]'

/** "Contact · 3×", "Cast", "new". */
export function entryLabel(entry: RegisterEntry | undefined): string {
  if (!entry) return 'new'
  const kind = entry.known
    ? { contact: 'Contact', cast: 'Cast', runner: 'Runner', johnson: 'Johnson' }[entry.known.kind]
    : ''
  const count = entry.mentions.length ? `${entry.mentions.length}×` : ''
  return [kind, count].filter(Boolean).join(' · ')
}
