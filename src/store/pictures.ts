/**
 * Pictures of gear from the user's own books, for the store. Rulebooks show
 * some items as a picture with the item's name as a caption in or just above
 * it; only a caption that names exactly one item counts, so a picture is never
 * put on the wrong item. Everything happens on this device, from the PDF the
 * user added; the pictures are kept locally and never uploaded.
 */
import type { PDFPageProxy } from 'pdfjs-dist'
import { db, type BookPicture, type CatalogEntry } from '../db/db'
import { loadPdfJs, openBook } from '../books/pdf'

/** Bump to look through books again (when the finding rules change). */
export const PICTURE_VERSION = 2

/** Entry kinds the store sells. */
export const STORE_KINDS = ['weapon', 'armor', 'gear', 'augmentation', 'matrixDevice', 'vehicle'] as const

type Box = [number, number, number, number]
type Matrix = [number, number, number, number, number, number]

const multiply = (a: Matrix, m: number[]): Matrix => [
  a[0] * m[0] + a[2] * m[1],
  a[1] * m[0] + a[3] * m[1],
  a[0] * m[2] + a[2] * m[3],
  a[1] * m[2] + a[3] * m[3],
  a[0] * m[4] + a[2] * m[5] + a[4],
  a[1] * m[4] + a[3] * m[5] + a[5],
]

/** Letters and digits only, lower case: "Ares Predator VI" and "ares predator VI" compare equal. */
export function compact(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, '')
}

/** Pictures on a page that aren't backgrounds or panels: boxes holding no smaller picture. */
export function innermostBoxes(boxes: Box[], pageWidth: number, pageHeight: number): Box[] {
  const sized = boxes.filter(([x0, y0, x1, y1]) => {
    const w = x1 - x0
    const h = y1 - y0
    // Big illustrations (scenes, chapter art) aren't pictures of one item.
    return w > 60 && h > 40 && w < pageWidth * 0.6 && h < pageHeight * 0.45
  })
  const area = (b: Box) => (b[2] - b[0]) * (b[3] - b[1])
  return sized.filter(
    (b) =>
      !sized.some(
        (o) =>
          o !== b &&
          o[0] >= b[0] - 1 &&
          o[2] <= b[2] + 1 &&
          o[1] >= b[1] - 1 &&
          o[3] <= b[3] + 1 &&
          area(o) < area(b) * 0.9,
      ),
  )
}

/** Heading-sized text inside the picture or just above it. */
export function captionFor(box: Box, text: { x: number; y: number; w: number; h: number; s: string }[]): string {
  return (
    text
      // The caption's middle is over the picture (not a heading in the next column).
      .filter((t) => {
        const middle = t.x + t.w / 2
        return t.h >= 11.5 && middle >= box[0] && middle <= box[2] && t.y >= box[1] && t.y <= box[3] + 45
      })
      .map((t) => t.s)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
  )
}

async function picturesOnPage(
  page: PDFPageProxy,
  OPS: Record<string, number>,
): Promise<{ box: Box; caption: string }[]> {
  const view = page.getViewport({ scale: 1 })
  const ops = await page.getOperatorList()
  let ctm: Matrix = [1, 0, 0, 1, 0, 0]
  const stack: Matrix[] = []
  const boxes: Box[] = []
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i]
    if (fn === OPS.save) stack.push(ctm)
    else if (fn === OPS.restore) ctm = stack.pop() ?? [1, 0, 0, 1, 0, 0]
    else if (fn === OPS.transform) ctm = multiply(ctm, ops.argsArray[i] as number[])
    else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) {
      const corners = [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ].map(([x, y]) => [ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]])
      boxes.push([
        Math.min(...corners.map((c) => c[0])),
        Math.min(...corners.map((c) => c[1])),
        Math.max(...corners.map((c) => c[0])),
        Math.max(...corners.map((c) => c[1])),
      ])
    }
  }
  const inner = innermostBoxes(boxes, view.width, view.height)
  if (!inner.length) return []
  const content = await page.getTextContent()
  const text = content.items.flatMap((item) =>
    'str' in item && item.str.trim()
      ? [{ x: item.transform[4], y: item.transform[5], w: item.width, h: item.height, s: item.str }]
      : [],
  )
  return inner.map((box) => ({ box, caption: captionFor(box, text) })).filter((p) => compact(p.caption).length >= 4)
}

const running = new Map<string, Promise<void>>()

/**
 * Look through the pages of a book where the store's items are, once per
 * book (and PICTURE_VERSION), and remember the captioned pictures.
 */
export function findBookPictures(bookId: string, onProgress?: (done: number, total: number) => void): Promise<void> {
  const key = `${bookId}|done|${PICTURE_VERSION}`
  let job = running.get(bookId)
  if (job) return job
  job = (async () => {
    if (await db.bookPictures.get(key)) return
    const entries = await db.catalog.where('bookId').equals(bookId).toArray()
    const pages = entries.filter((e) => (STORE_KINDS as readonly string[]).includes(e.kind)).map((e) => e.page)
    if (!pages.length) {
      await db.bookPictures.put({ id: key, bookId, page: 0, box: [0, 0, 0, 0], caption: '' })
      return
    }
    const [pdfjs, doc] = await Promise.all([loadPdfJs(), openBook(bookId)])
    const first = Math.max(1, Math.min(...pages) - 2)
    const last = Math.min(doc.numPages, Math.max(...pages) + 3)
    const found: BookPicture[] = []
    for (let n = first; n <= last; n++) {
      try {
        const page = await doc.getPage(n)
        const pictures = await picturesOnPage(page, pdfjs.OPS as unknown as Record<string, number>)
        pictures.forEach((p, i) => found.push({ id: `${bookId}|${n}|${i}`, bookId, page: n, ...p }))
      } catch {
        // An odd page; skip it.
      }
      onProgress?.(n - first + 1, last - first + 1)
    }
    await db.transaction('rw', db.bookPictures, async () => {
      await db.bookPictures.where('bookId').equals(bookId).delete()
      await db.bookPictures.bulkPut(found)
      await db.bookPictures.put({ id: key, bookId, page: 0, box: [0, 0, 0, 0], caption: '' })
    })
  })().finally(() => running.delete(bookId))
  running.set(bookId, job)
  return job
}

/**
 * Which picture shows which item: a caption that names exactly one item in the
 * same book. Captions naming several items, or none, are left out.
 */
export function matchPictures(entries: CatalogEntry[], pictures: BookPicture[]): Map<string, BookPicture> {
  const byBook = new Map<string, CatalogEntry[]>()
  for (const e of entries) byBook.set(e.bookId, [...(byBook.get(e.bookId) ?? []), e])
  const result = new Map<string, BookPicture>()
  for (const picture of pictures) {
    if (!picture.caption) continue
    const caption = compact(picture.caption)
    const named = (byBook.get(picture.bookId) ?? []).filter((e) => {
      const name = compact(e.name)
      return name.length >= 4 && (caption === name || caption.includes(name))
    })
    // Several entries can share a name (a table row and a rated variant): they're the same item.
    const names = new Set(named.map((e) => compact(e.name)))
    if (names.size !== 1) continue
    for (const e of named) if (!result.has(e.id)) result.set(e.id, picture)
  }
  return result
}

const drawing = new Map<string, Promise<string>>()

/** The picture cropped out of its page, as a data URL; drawn once and kept. */
export function pictureImage(picture: BookPicture): Promise<string> {
  if (picture.thumb) return Promise.resolve(picture.thumb)
  let job = drawing.get(picture.id)
  if (job) return job
  job = (async () => {
    const doc = await openBook(picture.bookId)
    const page = await doc.getPage(picture.page)
    const [x0, y0, x1, y1] = picture.box
    // About 360 px across is plenty for a card.
    const scale = Math.min(3, 360 / Math.max(1, x1 - x0))
    const viewport = page.getViewport({ scale })
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)
    await page.render({ canvas, viewport }).promise
    const [vx0, vy0] = viewport.convertToViewportPoint(x0, y0) as [number, number]
    const [vx1, vy1] = viewport.convertToViewportPoint(x1, y1) as [number, number]
    const left = Math.max(0, Math.floor(Math.min(vx0, vx1)))
    const top = Math.max(0, Math.floor(Math.min(vy0, vy1)))
    const width = Math.min(canvas.width - left, Math.ceil(Math.abs(vx1 - vx0)))
    const height = Math.min(canvas.height - top, Math.ceil(Math.abs(vy1 - vy0)))
    const crop = document.createElement('canvas')
    crop.width = width
    crop.height = height
    crop.getContext('2d')!.drawImage(canvas, left, top, width, height, 0, 0, width, height)
    const thumb = crop.toDataURL('image/jpeg', 0.82)
    await db.bookPictures.update(picture.id, { thumb })
    return thumb
  })().finally(() => drawing.delete(picture.id))
  drawing.set(picture.id, job)
  return job
}
