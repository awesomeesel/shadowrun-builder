import { describe, expect, it } from 'vitest'
import type { BookPicture, CatalogEntry } from '../db/db'
import { captionFor, compact, innermostBoxes, matchPictures } from './pictures'
import { itemIcon } from './itemIcon'

const entry = (id: string, name: string, bookId = 'crb', kind = 'weapon'): CatalogEntry =>
  ({ id, bookId, name, kind, category: 'Heavy pistols', page: 254 }) as unknown as CatalogEntry
const picture = (caption: string, bookId = 'crb'): BookPicture => ({
  id: `${bookId}|255|${caption}`,
  bookId,
  page: 255,
  box: [0, 0, 100, 100],
  caption,
})

describe('book pictures', () => {
  it('keeps the pictures themselves, not page backgrounds or the panels around them', () => {
    const page: [number, number, number, number] = [-9, -9, 613, 774]
    const panel: [number, number, number, number] = [-18, 481, 325, 644]
    const frame: [number, number, number, number] = [77, 477, 331, 626]
    const gun: [number, number, number, number] = [95, 490, 311, 610]
    const strip: [number, number, number, number] = [0, 375, 37, 686]
    const scene: [number, number, number, number] = [325, 318, 613, 766]
    expect(innermostBoxes([page, panel, frame, gun, strip, scene], 612, 765)).toEqual([gun])
  })

  it('reads a caption in or just above the picture, ignoring body text', () => {
    const text = [
      { x: 120, y: 630, w: 160, h: 14, s: 'Ares Viper' },
      { x: 250, y: 630, w: 90, h: 14, s: 'Slivergun' },
      { x: 90, y: 465, w: 200, h: 13, s: 'Browning Ultra Power' },
      { x: 104, y: 449, w: 300, h: 11, s: 'Once the Predator’s primary competition' },
      // A heading in the next column, level with the picture.
      { x: 330, y: 600, w: 220, h: 13, s: 'Ruger Super Warhawk' },
    ]
    expect(captionFor([95, 490, 311, 610], text)).toBe('Ares Viper Slivergun')
  })

  it('matches a caption that names exactly one item, letter-spacing and case aside', () => {
    const entries = [
      entry('a', 'Ares Predator VI'),
      entry('b', 'Walther Palm Pistol'),
      entry('c', 'Defiance T-250'),
      entry('d', 'Ingram Smartgun XI'),
      entry('e', 'Ares Predator VI', 'fs'),
    ]
    const pictures = [
      picture('ares predator VI'),
      picture('w alther palm pistol'),
      picture('Shotguns Defiance T-250 ingram smartgun xI'),
      picture('HONING YOUR EDGE'),
    ]
    const matched = matchPictures(entries, pictures)
    expect(matched.get('a')?.caption).toBe('ares predator VI')
    expect(matched.get('b')?.caption).toBe('w alther palm pistol')
    // Two items in one caption: neither gets it. Another book's entry doesn't borrow it either.
    expect(matched.has('c')).toBe(false)
    expect(matched.has('d')).toBe(false)
    expect(matched.has('e')).toBe(false)
    expect(compact('Colt America L36')).toBe('coltamerical36')
  })

  it('picks a fitting tile icon when there is no picture', () => {
    expect(itemIcon({ kind: 'weapon', category: 'Blades', name: 'Katana' }).displayName).toMatch(/Sword/)
    expect(itemIcon({ kind: 'vehicle', category: 'Drones', name: 'Fly-Spy' }).displayName).toMatch(/Bot/)
  })
})
