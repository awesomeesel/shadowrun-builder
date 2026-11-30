import type { Sketch, SketchStroke } from '../map/sketch'
import type { BattleMap, TokenView } from '../map/battleMap'
import type { Encounter } from '../model/encounter'
import Dexie, { type EntityTable } from 'dexie'
import type { ExtractedEntry } from '../books/extract'
import type { PageLayout } from '../books/layout'
import type { PageMapping } from '../books/pages'
import type { Character } from '../model/character'
import type { GmMessage } from '../share/messages'
import type { NpcEntry } from '../rules/sr6/npc'

/** A rulebook PDF the user added. The file itself lives in `bookFiles`. */
export interface Book extends PageMapping {
  id: string
  /** Code used in page references, e.g. 'CRB'. */
  code: string
  title: string
  fileName: string
  size: number
  addedAt: string
  /** Pages whose text has been extracted for search; equals pageCount when done. */
  indexedPages: number
  /** EXTRACTOR_VERSION the catalog was last built with; 0 = not built. */
  extractedVersion?: number
  /** Google Drive file holding this PDF, once uploaded. */
  driveFileId?: string
}

export interface BookFile {
  id: string
  blob: Blob
}

export interface BookPageText {
  bookId: string
  /** 1-based PDF page. */
  page: number
  text: string
}

/** Positioned text of one page, kept so the catalog can be rebuilt without re-reading the PDF. */
export interface BookPageLayout extends PageLayout {
  bookId: string
  /** 1-based PDF page. */
  page: number
}

/** Where a character lives in Google Drive and which version both sides last agreed on. */
export interface SyncState {
  /** Character id. */
  id: string
  driveFileId: string
  /** The character's updatedAt when it was last uploaded or downloaded. */
  syncedUpdatedAt: string
}

/** A character deleted on this device, so the next sync can remove it from Drive too. */
export interface DeletedCharacter {
  id: string
  deletedAt: string
}

/** A part of a book under one heading, for search (see books/sections.ts). */
export interface BookSectionRow {
  bookId: string
  /** Order in the book. */
  index: number
  page: number
  path: string[]
  text: string[]
}

/** A rules item recognised in one of the user's books. */
export type CatalogEntry = ExtractedEntry & { id: string; bookId: string }

/** A campaign this device runs (GM) or shares characters with (player). Code and password stay on the device. */
export interface Campaign {
  /** Room id derived from the code and password. */
  id: string
  role: 'gm' | 'player'
  code: string
  password: string
  name: string
  /** Characters on this device shared with the GM. */
  characterIds: string[]
  /** updatedAt of each character as last sent, so unchanged sheets aren't sent again. */
  pushed: Record<string, string>
  joinedAt: string
  /** Last change to what's backed up to Drive (name, code, notes, run log…); not set by sharing bookkeeping. */
  updatedAt?: string
  lastSyncAt?: string
  /** Last problem talking to the server, shown in the share dialog. */
  error?: string
  /** The GM closed the campaign. */
  closed?: boolean
  /** GM's notes: plot threads, recurring NPCs, loose ends. Kept on this device only. */
  notes?: string
  /** The GM hid the join panel; it opens from "Join info" instead. */
  joinHidden?: boolean
  /** Game nights played, newest last. */
  runs?: CampaignRun[]
  /** Recurring NPCs: contacts, Johnsons, rivals, villains. */
  cast?: CastMember[]
  /** Jobs the runners were offered or took. */
  jobs?: CampaignJob[]
  /** The GM's sketch pad, for showing the players a rough layout. */
  sketch?: Sketch
  /**
   * The campaign's GM key: lets the GM's other devices act as GM on the server.
   * Kept in the GM's Drive backup, never shown to players.
   */
  gmSecret?: string
  /** Whether this device may send to the players (this device's bookkeeping, not backed up). */
  gmAccess?: 'ok' | 'no-key' | 'refused'
  /** What the GM may send to players' sheets; both on unless switched off. */
  gmSends?: { damage: boolean; rewards: boolean }
  /**
   * Nuyen per karma when runners swap one for the other (SWC p. 153 uses 2,000).
   * Set by the GM; on a player's device, the GM's rate as last received.
   */
  karmaRate?: number
}

/** A message from the GM waiting for the player to accept or decline it. */
export interface InboxItem {
  /** `${roomId}/${messageId}` */
  id: string
  roomId: string
  messageId: string
  characterId: string
  campaignName: string
  message: GmMessage
  sentAt: string
  /** Accepted or declined here, but not yet removed from the server (e.g. offline). */
  handled?: boolean
}

/** A handout from the GM the player kept: a map, a picture, a message. */
export interface Handout {
  /** The inbox item's id. */
  id: string
  characterId: string
  campaignName: string
  title: string
  text: string
  /** JPEG data URL. */
  image?: string
  receivedAt: string
}

/**
 * Something the runners can dig into during legwork, with what they learn at
 * each number of hits (CRB p. 50: 1 is common knowledge, 10 deep secrets).
 */
export interface LegworkTopic {
  id: string
  question: string
  tiers: { id: string; hits: number; text: string; revealed: boolean }[]
}

/** A chat message as stored on this device, unsealed. */
export interface ChatMessage {
  /** `${roomId}/${messageId}` */
  id: string
  roomId: string
  messageId: string
  /** User id of the device that wrote it. */
  author: string
  createdAt: string
  from: { kind: 'runner' | 'gm' | 'npc'; name: string; characterId?: string }
  text: string
  /** A whisper to one runner (character id); everyone else's app doesn't show it. */
  to?: string
  toName?: string
  /** A legwork roll: what was asked, how, and how many levels it got. */
  legwork?: { jobId: string; topicId: string; question: string; method: string; level: number }
}

/** A job as the players see it: no twists, the Johnson by name. */
export interface PlayerJob {
  id: string
  title: string
  kind: string
  status: CampaignJob['status']
  johnson: string
  nuyen: number
  karma: number
  deadline: string
  brief: string
  objectives: { text: string; done: boolean }[]
  /** Legwork questions with only what the GM has revealed, and how many levels are still hidden. */
  legwork?: { id: string; question: string; tiers: { hits: number; text: string }[]; hidden: number }[]
}

/** The jobs the GM of a joined campaign shows the players, as last received. */
export interface JobBoard {
  /** Campaign room id. */
  roomId: string
  jobs: PlayerJob[]
  updatedAt: string
}

/** The battle map the GM of a joined campaign is showing, as last received. */
export interface MapBoard {
  /** Campaign room id. */
  roomId: string
  /** The encounter's name. */
  title: string
  map: BattleMap
  tokens: TokenView[]
  updatedAt: string
}

/** The sketch the GM of a joined campaign is showing, as last received. */
/**
 * A picture in one of the user's books with its caption, for the store. Found
 * and cropped on this device from the user's own PDF; never leaves it.
 */
export interface BookPicture {
  /** `${bookId}|${page}|${index}`, or `${bookId}|done|${version}` once a book has been looked through. */
  id: string
  bookId: string
  page: number
  /** PDF-space box (y grows upwards). */
  box: [x0: number, y0: number, x1: number, y1: number]
  caption: string
  /** The cropped picture as a data URL, once drawn. */
  thumb?: string
}

/** The GM's session for the campaign tonight, as everyone in it sees it. */
export interface LiveSession {
  id: string
  title: string
  /** The job it's about, if the GM picked one. */
  jobId?: string
  jobTitle?: string
  startedAt: string
  /** Set when the GM ends it; players then end their own. */
  endedAt: string | null
}

export interface SessionBoard {
  /** Campaign room id. */
  roomId: string
  session: LiveSession | null
  updatedAt: string
}

export interface SketchBoard {
  /** Campaign room id. */
  roomId: string
  strokes: SketchStroke[]
  updatedAt: string
}

/** A message the GM sent that the player hasn't handled yet. */
export interface OutboxItem {
  /** `${roomId}/${messageId}` */
  id: string
  roomId: string
  messageId: string
  /** The sheet id it went to. */
  to: string
  message: GmMessage
  sentAt: string
}

/** A recurring person in the GM's campaign, ready to drop into an encounter. */
export interface CastMember {
  id: string
  name: string
  /** What they are to the runners, e.g. "Fixer", "Mr. Johnson (Renraku)". */
  role: string
  attitude: 'ally' | 'neutral' | 'enemy'
  notes: string
  /** Stats from a book stat block (a copy, so it stays if the book is removed)… */
  npc?: NpcEntry
  /** …or a few quick numbers. Neither: a roleplay-only character. */
  custom?: { initiativeScore: number; initiativeDice: number; defenseRating: number; monitor: number; pool: number }
  updatedAt: string
}

/** A job (a run, a quest) in the GM's campaign: who's paying, what's needed, how it went. */
export interface CampaignJob {
  id: string
  title: string
  /** Heist, extraction, courier… free text. */
  kind: string
  status: 'offered' | 'legwork' | 'underway' | 'done' | 'failed'
  /** Cast member paying for it. */
  johnsonId?: string
  /** Offered to each runner. */
  nuyen: number
  karma: number
  /** Free text: "Friday midnight", "3 days". */
  deadline: string
  /** What the Johnson told them. */
  brief: string
  /** What the Johnson didn't: complications, double-crosses. */
  twists: string
  objectives: { id: string; text: string; done: boolean }[]
  /** Other cast members in it: the target, a contact, the rival team. */
  castIds: string[]
  encounterIds: string[]
  /** Kept off the players' job list (e.g. a job they haven't heard of yet). */
  hidden?: boolean
  /** What there is to find out, question by question, for the legwork. */
  legwork?: LegworkTopic[]
  createdAt: string
  updatedAt: string
}

/** One game night in the GM's run log. */
export interface CampaignRun {
  id: string
  /** yyyy-mm-dd */
  date: string
  title: string
  notes: string
  /** Paid to each runner who was there. */
  karma: number
  nuyen: number
  /** Character ids of the runners who played. */
  runnerIds: string[]
  /** Their names then, in case a runner is no longer shared. */
  runnerNames: string[]
  /** The job this paid out for. */
  jobId?: string
}

/** A player's character as the GM received it: live from a campaign, or from a file. */
export interface SharedSheet {
  /** `${roomId}/${sheetId}`; imported copies use sheet id `file-${characterId}`. */
  id: string
  /** Campaign room id. */
  roomId: string
  sheetId: string
  character: Character
  /** When the player last changed it. */
  updatedAt: string
  receivedAt: string
}

export const db = new Dexie('shadowrun-builder') as Dexie & {
  characters: EntityTable<Character, 'id'>
  books: EntityTable<Book, 'id'>
  bookFiles: EntityTable<BookFile, 'id'>
  bookText: Dexie.Table<BookPageText, [string, number]>
  bookPages: Dexie.Table<BookPageLayout, [string, number]>
  catalog: EntityTable<CatalogEntry, 'id'>
  bookSections: Dexie.Table<BookSectionRow, [string, number]>
  jobBoards: EntityTable<JobBoard, 'roomId'>
  mapBoards: EntityTable<MapBoard, 'roomId'>
  sketchBoards: EntityTable<SketchBoard, 'roomId'>
  sessionBoards: EntityTable<SessionBoard, 'roomId'>
  bookPictures: EntityTable<BookPicture, 'id'>
  chatMessages: EntityTable<ChatMessage, 'id'>
  syncState: EntityTable<SyncState, 'id'>
  deletedCharacters: EntityTable<DeletedCharacter, 'id'>
  encounters: EntityTable<Encounter, 'id'>
  campaigns: EntityTable<Campaign, 'id'>
  sharedSheets: EntityTable<SharedSheet, 'id'>
  deletedGmItems: EntityTable<DeletedGmItem, 'id'>
  inbox: EntityTable<InboxItem, 'id'>
  outbox: EntityTable<OutboxItem, 'id'>
  handouts: EntityTable<Handout, 'id'>
}

/** GM data deleted on this device, so the next Drive sync trashes it there too. */
export interface DeletedGmItem {
  /** `${kind}:${itemId}`, e.g. "encounter:…". */
  id: string
  deletedAt: string
}

db.version(1).stores({
  characters: 'id, name, updatedAt',
})

// Book metadata and file blobs are separate tables so listing books doesn't load whole PDFs.
db.version(2).stores({
  books: 'id, code',
  bookFiles: 'id',
  bookText: '[bookId+page], bookId',
})

// Version 3 keeps text positions so tables and columns can be read; existing books are re-indexed.
db.version(3)
  .stores({
    bookPages: '[bookId+page], bookId',
    catalog: 'id, bookId, kind, name',
  })
  .upgrade(async (tx) => {
    await tx.table('bookText').clear()
    await tx
      .table('books')
      .toCollection()
      .modify((book: Book) => {
        book.indexedPages = 0
        book.extractedVersion = 0
      })
  })

// Version 4 adds Google Drive sync bookkeeping.
db.version(4).stores({
  syncState: 'id',
  deletedCharacters: 'id',
})

// Version 5 adds the GM's encounters.
db.version(5).stores({
  encounters: 'id, updatedAt',
})

// Version 6 adds sharing sheets with the GM.
db.version(6).stores({
  campaigns: 'id, role',
  sharedSheets: 'id, roomId',
})

// Version 7 backs GM data up to Drive.
db.version(7).stores({
  deletedGmItems: 'id',
})

// Version 8 adds messages from the GM to players (damage, statuses, Edge, rewards).
db.version(8).stores({
  inbox: 'id, characterId, roomId',
  outbox: 'id, roomId',
})

// Version 9 keeps handouts from the GM on the player's device.
db.version(9).stores({
  handouts: 'id, characterId',
})

// Version 10 splits books into sections at their headings, for ranked rules search.
db.version(10).stores({
  bookSections: '[bookId+index], bookId',
})

// Version 11 keeps the jobs the GM shows players in joined campaigns.
db.version(11).stores({
  jobBoards: 'roomId',
})

// Version 12 keeps the battle map the GM shows players in joined campaigns.
db.version(12).stores({
  mapBoards: 'roomId',
})

// Version 13 keeps the sketch the GM shows players in joined campaigns.
db.version(13).stores({
  sketchBoards: 'roomId',
})
db.version(14).stores({
  sessionBoards: 'roomId',
})
db.version(15).stores({
  bookPictures: 'id, bookId',
})
db.version(16).stores({
  chatMessages: 'id, roomId',
})
