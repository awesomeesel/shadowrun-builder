import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, BookOpen, Search, ShoppingCart, Store, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Portrait } from '../components/art'
import { noAutofill, noAutofillField } from '../components/noAutofill'
import { RulesButton } from '../components/RulesPanel'
import { pdfPageToPrinted } from '../books/pages'
import { entrySummary, ratingRange, toCharacterItem } from '../books/toCharacter'
import { db, type Book, type BookPicture, type CatalogEntry } from '../db/db'
import { useCharacterDraft } from '../hooks/useCharacterDraft'
import { CharacterSchema, migrateCharacter, type Character } from '../model/character'
import { parseAvailability, type Availability } from '../rules/sr6/shopping'
import { AUGMENTATION_GRADES, type GradeId } from '../rules/sr6/special'
import { ShopDialog, type ShopPick } from '../pages/character/play/ShopDialog'
import { ItemTile } from './art'
import { findBookPictures, matchPictures, pictureImage, STORE_KINDS } from './pictures'

type Kind = (typeof STORE_KINDS)[number]

const KIND_LABELS: Record<Kind, string> = {
  weapon: 'Weapons',
  armor: 'Armor',
  gear: 'Gear',
  augmentation: 'Augmentations',
  matrixDevice: 'Matrix',
  vehicle: 'Vehicles & drones',
}

const PAGE = 48

interface Row {
  entry: CatalogEntry
  book?: Book
  price: number
  availability: Availability | null
  /** Rating the price is for (the lowest), or 0. */
  rating: number
  picture?: BookPicture
}

const yen = (n: number) => `${n.toLocaleString()}¥`

/** The price and Availability of an item at a rating and grade. */
function priced(entry: CatalogEntry, book: Book | undefined, rating: number, grade: GradeId = 'standard') {
  const { list, item } = toCharacterItem(entry, book, { rating, grade })
  const record = item as unknown as Record<string, unknown>
  return {
    list,
    item: record,
    price: Number(record.cost ?? 0),
    availability: 'availability' in entry ? parseAvailability(entry.availability, rating) : null,
  }
}

/**
 * A store to browse: everything buyable in the user's books, with pictures
 * from the books where a caption names the item, filters for Availability,
 * legality and price, and a Buy button that opens the shop for a runner.
 */
export function StorePage() {
  const [params, setParams] = useSearchParams()
  const entries = useLiveQuery(() =>
    db.catalog
      .where('kind')
      .anyOf([...STORE_KINDS])
      .toArray(),
  )
  const books = useLiveQuery(() => db.books.toArray())
  const pictures = useLiveQuery(() => db.bookPictures.filter((p) => !!p.caption).toArray())
  const characters = useLiveQuery(async () =>
    (await db.characters.orderBy('name').toArray()).flatMap((raw): Character[] => {
      const parsed = CharacterSchema.safeParse(migrateCharacter(raw))
      return parsed.success && parsed.data.mode === 'free' && !parsed.data.conflictOf ? [parsed.data] : []
    }),
  )
  const [kind, setKind] = useState<Kind | 'all'>('all')
  const [category, setCategory] = useState('')
  const [query, setQuery] = useState('')
  const [maxAvailability, setMaxAvailability] = useState(12)
  const [legality, setLegality] = useState<'all' | '' | 'L' | 'I'>('all')
  const [affordable, setAffordable] = useState(false)
  const [sort, setSort] = useState<'name' | 'price' | 'availability'>('name')
  const [shown, setShown] = useState(PAGE)
  const [open, setOpen] = useState<Row | null>(null)
  const [progress, setProgress] = useState('')

  const runnerId = params.get('runner') ?? characters?.[0]?.id ?? ''
  const runner = characters?.find((c) => c.id === runnerId)

  // Look through each book for pictures once (it's remembered), one book at a time.
  const bookKey = (books ?? [])
    .filter((b) => (b.extractedVersion ?? 0) > 0)
    .map((b) => b.id)
    .join('|')
  useEffect(() => {
    if (!bookKey) return
    let cancelled = false
    void (async () => {
      for (const id of bookKey.split('|')) {
        if (cancelled) return
        const title = books?.find((b) => b.id === id)?.code || 'a book'
        await findBookPictures(id, (done, total) => {
          if (!cancelled && done < total)
            setProgress(`Finding pictures in ${title}… ${Math.round((done / total) * 100)}%`)
        }).catch(() => {})
      }
      if (!cancelled) setProgress('')
    })()
    return () => {
      cancelled = true
    }
    // books is read for titles only; bookKey decides when to run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookKey])

  const rows = useMemo<Row[]>(() => {
    if (!entries) return []
    const bookById = new Map((books ?? []).map((b) => [b.id, b]))
    const matched = matchPictures(entries, pictures ?? [])
    return entries.flatMap((entry) => {
      const book = bookById.get(entry.bookId)
      const rating = ratingRange(entry)?.min ?? 0
      try {
        const { price, availability } = priced(entry, book, rating)
        return [{ entry, book, price, availability, rating, picture: matched.get(entry.id) }]
      } catch {
        return []
      }
    })
  }, [entries, books, pictures])

  const categories = useMemo(
    () => [...new Set(rows.filter((r) => kind === 'all' || r.entry.kind === kind).map((r) => r.entry.category))].sort(),
    [rows, kind],
  )

  const filtered = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    const list = rows.filter((r) => {
      if (kind !== 'all' && r.entry.kind !== kind) return false
      if (category && r.entry.category !== category) return false
      if (words.length && !words.every((w) => `${r.entry.name} ${r.entry.category}`.toLowerCase().includes(w)))
        return false
      if (r.availability && r.availability.rating > maxAvailability) return false
      if (legality !== 'all' && (r.availability?.legality ?? '') !== legality) return false
      if (affordable && runner && r.price > runner.nuyen) return false
      return true
    })
    const by = {
      name: (a: Row, b: Row) => a.entry.name.localeCompare(b.entry.name),
      price: (a: Row, b: Row) => a.price - b.price || a.entry.name.localeCompare(b.entry.name),
      availability: (a: Row, b: Row) =>
        (a.availability?.rating ?? 99) - (b.availability?.rating ?? 99) || a.entry.name.localeCompare(b.entry.name),
    }[sort]
    // Items with a picture first when sorting by name, so the store looks like one.
    return list.sort((a, b) => (sort === 'name' ? Number(!!b.picture) - Number(!!a.picture) : 0) || by(a, b))
  }, [rows, kind, category, query, maxAvailability, legality, affordable, runner, sort])

  useEffect(() => setShown(PAGE), [kind, category, query, maxAvailability, legality, affordable, sort])

  const noBooks = entries && entries.length === 0

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-line bg-bg/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-8">
          <Link to="/" className="text-muted hover:text-fg" aria-label="Home">
            <ArrowLeft className="size-5" />
          </Link>
          <h1 className="mr-auto flex items-center gap-2 font-display text-2xl font-semibold">
            <Store className="size-6 text-accent" /> Store
          </h1>
          {characters && characters.length > 0 && (
            <label className="flex items-center gap-2 text-sm">
              {runner && <Portrait src={runner.portrait} metatype={runner.metatype} className="size-8" />}
              <select
                {...noAutofillField}
                className="input py-1.5"
                value={runnerId}
                onChange={(e) => setParams({ runner: e.target.value }, { replace: true })}
                aria-label="Shopping for"
              >
                {characters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {yen(c.nuyen)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="no-scrollbar mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-2 sm:px-8">
          {(['all', ...STORE_KINDS] as const).map((k) => (
            <button
              key={k}
              className={`chip shrink-0 cursor-pointer ${kind === k ? 'border-accent bg-accent/15 text-accent' : 'text-muted hover:text-fg'}`}
              onClick={() => {
                setKind(k)
                setCategory('')
              }}
            >
              {k === 'all' ? 'Everything' : KIND_LABELS[k]}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5 sm:px-8">
        {noBooks ? (
          <div className="card p-6 text-sm">
            <p className="mb-3 text-muted">
              The store sells what’s in your rulebooks. Add your PDFs in the Library and they fill the shelves, with
              pictures where the books have them.
            </p>
            <Link to="/library" className="btn btn-primary">
              <BookOpen className="size-4" /> Go to the Library
            </Link>
          </div>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-end gap-2">
              <label className="relative min-w-52 flex-1">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted" />
                <input
                  {...noAutofill}
                  type="search"
                  className="input w-full pl-8"
                  placeholder="Search: Predator, medkit, wired reflexes…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              {categories.length > 1 && (
                <select
                  {...noAutofillField}
                  className="input w-auto py-2"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  aria-label="Section"
                >
                  <option value="">All sections</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              )}
              <select
                {...noAutofillField}
                className="input w-auto py-2"
                value={legality}
                onChange={(e) => setLegality(e.target.value as typeof legality)}
                aria-label="Legality"
              >
                <option value="all">Legal or not</option>
                <option value="">Legal</option>
                <option value="L">License (L)</option>
                <option value="I">Illegal (I)</option>
              </select>
              <select
                {...noAutofillField}
                className="input w-auto py-2"
                value={maxAvailability}
                onChange={(e) => setMaxAvailability(Number(e.target.value))}
                aria-label="Highest Availability"
              >
                <option value={12}>Any Availability</option>
                {[2, 3, 4, 5, 6, 7, 8].map((a) => (
                  <option key={a} value={a}>
                    Availability {a} or less
                  </option>
                ))}
              </select>
              <select
                {...noAutofillField}
                className="input w-auto py-2"
                value={sort}
                onChange={(e) => setSort(e.target.value as typeof sort)}
                aria-label="Sort"
              >
                <option value="name">By name</option>
                <option value="price">Cheapest first</option>
                <option value="availability">Easiest to get first</option>
              </select>
              {runner && (
                <label className="flex items-center gap-1.5 py-2 text-xs">
                  <input
                    type="checkbox"
                    className="size-4 accent-accent"
                    checked={affordable}
                    onChange={(e) => setAffordable(e.target.checked)}
                  />
                  What {runner.name} can afford
                </label>
              )}
            </div>
            <p className="mb-3 text-xs text-muted">
              {filtered.length.toLocaleString()} {filtered.length === 1 ? 'item' : 'items'}
              {progress && ` · ${progress}`}
            </p>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {filtered.slice(0, shown).map((r) => (
                <li key={r.entry.id}>
                  <ItemCard row={r} onOpen={() => setOpen(r)} />
                </li>
              ))}
            </ul>
            {filtered.length > shown && (
              <button className="btn mx-auto mt-4 flex" onClick={() => setShown(shown + PAGE)}>
                Show more ({filtered.length - shown} left)
              </button>
            )}
            {entries && filtered.length === 0 && (
              <p className="card p-6 text-center text-sm text-muted">Nothing matches. Loosen the filters.</p>
            )}
          </>
        )}
      </main>
      {open && <ItemDialog row={open} runner={runner} onClose={() => setOpen(null)} />}
      <RulesButton />
    </div>
  )
}

/** A book picture, drawn when the card scrolls into view. */
function BookPictureImage({ picture, className = '' }: { picture: BookPicture; className?: string }) {
  const [src, setSrc] = useState(picture.thumb ?? '')
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (src) return
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver((seen) => {
      if (!seen.some((s) => s.isIntersecting)) return
      observer.disconnect()
      void pictureImage(picture)
        .then(setSrc)
        .catch(() => {})
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [picture, src])
  return (
    <div ref={ref} className={`grid place-items-center overflow-hidden bg-white ${className}`}>
      {src ? (
        <img src={src} alt="" className="size-full object-contain" />
      ) : (
        <div className="size-full animate-pulse bg-surface" />
      )}
    </div>
  )
}

function AvailabilityBadge({ availability }: { availability: Availability | null }) {
  if (!availability) return null
  const tone =
    availability.legality === 'I'
      ? 'border-danger/50 text-danger'
      : availability.legality === 'L'
        ? 'border-amber/50 text-amber'
        : 'border-line text-muted'
  return (
    <span
      className={`chip shrink-0 text-[10px] ${tone}`}
      title={
        availability.legality === 'I'
          ? 'Illegal: only through a contact'
          : availability.legality === 'L'
            ? 'Needs a license'
            : 'Legal'
      }
    >
      Avail {availability.rating}
      {availability.legality && `(${availability.legality})`}
    </span>
  )
}

function ItemCard({ row: r, onOpen }: { row: Row; onOpen: () => void }) {
  const rated = !!ratingRange(r.entry)
  return (
    <button
      className="card group flex h-full w-full flex-col overflow-hidden text-left transition-colors hover:border-accent/50"
      onClick={onOpen}
    >
      {r.picture ? (
        <BookPictureImage picture={r.picture} className="aspect-[4/3] w-full" />
      ) : (
        <ItemTile entry={r.entry} className="aspect-[4/3] w-full" />
      )}
      <div className="flex flex-1 flex-col gap-1 p-2.5">
        <div className="line-clamp-2 leading-tight font-semibold group-hover:text-accent">{r.entry.name}</div>
        <div className="truncate text-[11px] text-muted">{r.entry.category}</div>
        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          <span className="font-display text-lg text-accent tabular-nums">
            {rated && <span className="text-[10px] text-muted">from </span>}
            {r.price ? yen(r.price) : '–'}
          </span>
          <AvailabilityBadge availability={r.availability} />
        </div>
      </div>
    </button>
  )
}

/** One item up close: the picture, its stats, rating and grade, and Buy. */
function ItemDialog({ row: r, runner, onClose }: { row: Row; runner?: Character; onClose: () => void }) {
  const range = ratingRange(r.entry)
  const [rating, setRating] = useState(r.rating)
  const [grade, setGrade] = useState<GradeId>('standard')
  const [buying, setBuying] = useState<ShopPick | null>(null)
  const now = priced(r.entry, r.book, rating, grade)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !buying && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, buying])
  const page = r.book ? pdfPageToPrinted(r.book, r.entry.page) : ''
  const summary = entrySummary(r.entry)
    .split(' · ')
    .filter((part) => !part.endsWith('¥'))
    .join(' · ')

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
        onClick={onClose}
      >
        <div
          className="card max-h-[94vh] w-full max-w-lg overflow-y-auto rounded-b-none sm:rounded-b-xl"
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-label={r.entry.name}
        >
          <div className="relative">
            {r.picture ? (
              <BookPictureImage picture={r.picture} className="aspect-[16/9] w-full" />
            ) : (
              <ItemTile entry={r.entry} className="aspect-[16/9] w-full" />
            )}
            <button
              className="absolute top-2 right-2 rounded-full bg-black/60 p-1.5 text-white hover:bg-black/80"
              onClick={onClose}
              aria-label="Close"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="grid gap-3 p-5 text-sm">
            <div>
              <h2 className="font-display text-2xl leading-tight">{r.entry.name}</h2>
              <div className="text-xs text-muted">
                {r.entry.category}
                {r.book && (
                  <>
                    {' · '}
                    <Link to={`/book/${r.book.id}?pdf=${r.entry.page}`} className="text-accent hover:underline">
                      {r.book.code || r.book.title} p. {page}
                    </Link>
                  </>
                )}
              </div>
            </div>
            {summary && <p className="text-muted">{summary}</p>}
            {(range || r.entry.kind === 'augmentation') && (
              <div className="flex flex-wrap gap-3">
                {range && (
                  <label>
                    <span className="mb-1 block text-xs text-muted">Rating</span>
                    <select
                      {...noAutofillField}
                      className="input"
                      value={rating}
                      onChange={(e) => setRating(Number(e.target.value))}
                    >
                      {Array.from({ length: range.max - range.min + 1 }, (_, i) => range.min + i).map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {r.entry.kind === 'augmentation' && (
                  <label>
                    <span className="mb-1 block text-xs text-muted">Grade</span>
                    <select
                      {...noAutofillField}
                      className="input"
                      value={grade}
                      onChange={(e) => setGrade(e.target.value as GradeId)}
                    >
                      {(Object.keys(AUGMENTATION_GRADES) as GradeId[]).map((g) => (
                        <option key={g} value={g}>
                          {AUGMENTATION_GRADES[g].name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            )}
            <div className="flex items-center justify-between gap-3 rounded-lg border border-line bg-bg/40 p-3">
              <span className="font-display text-2xl text-accent tabular-nums">{now.price ? yen(now.price) : '–'}</span>
              <AvailabilityBadge availability={now.availability} />
            </div>
            {r.picture && (
              <p className="text-[11px] text-muted">
                Picture from your copy of {r.book?.code || 'the book'}, kept on this device.
              </p>
            )}
            {runner ? (
              <button
                className="btn btn-primary"
                onClick={() => setBuying({ list: now.list, item: now.item, entry: r.entry, rating })}
              >
                <ShoppingCart className="size-4" /> Buy for {runner.name}…
              </button>
            ) : (
              <p className="text-xs text-muted">Make or import a runner to buy things.</p>
            )}
          </div>
        </div>
      </div>
      {buying && runner && (
        <BuyFor
          runnerId={runner.id}
          pick={buying}
          onClose={(bought) => {
            setBuying(null)
            if (bought) onClose()
          }}
        />
      )}
    </>
  )
}

/** The shop dialog for one runner, opened from the store with the item picked. */
function BuyFor({ runnerId, pick, onClose }: { runnerId: string; pick: ShopPick; onClose: (bought: boolean) => void }) {
  const { character, update } = useCharacterDraft(runnerId)
  if (!character) return null
  return <ShopDialog character={character} update={update} initial={pick} onClose={(bought) => onClose(!!bought)} />
}
