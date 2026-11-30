import { createElement } from 'react'
import type { CatalogEntry } from '../db/db'
import { itemIcon, KIND_COLORS } from './itemIcon'

/** Our own tile for items without a picture from the books. */
export function ItemTile({
  entry,
  className = '',
}: {
  entry: Pick<CatalogEntry, 'kind' | 'category' | 'name'>
  className?: string
}) {
  const color = KIND_COLORS[entry.kind] ?? '#adb5bd'
  return (
    <div
      className={`relative grid place-items-center overflow-hidden bg-bg ${className}`}
      style={{
        backgroundImage: `radial-gradient(circle at 30% 20%, ${color}33, transparent 60%), linear-gradient(135deg, ${color}14, transparent 70%)`,
      }}
      aria-hidden
    >
      <svg className="absolute inset-0 size-full opacity-[0.07]" aria-hidden>
        <defs>
          <pattern id={`grid-${entry.kind}`} width="16" height="16" patternUnits="userSpaceOnUse">
            <path d="M16 0H0V16" fill="none" stroke="currentColor" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#grid-${entry.kind})`} />
      </svg>
      {createElement(itemIcon(entry), {
        className: 'relative size-12',
        strokeWidth: 1.25,
        style: { color, filter: `drop-shadow(0 0 10px ${color}88)` },
      })}
    </div>
  )
}
