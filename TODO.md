# TODO

Ideas and plans for Shadowrun Builder. Add your own anywhere; tick them off with `[x]` when done.

## Next up

- [x] **Spells in play** – a "Cast" button per spell that rolls Sorcery + Magic, then drain. Track sustained
      spells and the dice penalty they give.
- [x] **Spirits, sprites and drones in play** – summon/compile with services or tasks, damage tracks, quick rolls.
      Drones get their own damage track and pilot rolls.
- [x] **Quick make: autosofts for drones** – quick-made riggers' drones have no autosofts yet (add them on the Edit tab).
- [x] **Banishing and decompiling** – roll against someone else's spirit or sprite.

## Later

- [x] **GM screen** – encounters with turn order, actions, damage, statuses and rolls; enemies from the books'
      stat blocks, spirits, runners and quick enemies; a rules reference with book search.
- [x] **GM ↔ players** – campaigns with a QR code, code and optional password (Firebase, encrypted on the device);
      the GM sees shared sheets live and read-only. "Send a copy" as the no-internet fallback. Setup:
      FIREBASE_SETUP.md.
- [x] **GM → players** – the GM sends damage, statuses, Edge, karma and nuyen to shared runners; players accept
      or decline; the GM switches each kind on or off per campaign.
- [x] **Cast of recurring NPCs** – per campaign, with notes, attitude and optional stats; add to encounters.
- [x] **Player statuses on GM cards** – shared runners' own statuses show in encounters and count for initiative.
- [x] **Sample encounters and Composure reminder** – grunts by Professional Rating from the books; Composure
      prompt once boxes exceed the rating.
- [x] **Matrix participant in encounters** – a host with IC that can join an encounter, for deckers to fight.
- [x] **Edge for grunts in encounters** – Edge actions from the card; once-per-round use for grunt groups.
- [x] **Jobs for the GM** – per campaign: Johnson, pay, deadline, brief, twists, objectives, linked encounters;
      pay out to the run log.
- [x] **Live at the table** – players' initiative on the GM's encounter cards, a live table feed of rolls, and
      handouts (pictures by drag, paste or file) to players' phones.
- [x] **Ammo and paying in play** – ammo types with AR/DV changes, spare rounds, buying at the book's prices; Pay /
      Got paid buttons with quick amounts.
- [x] **Jobs for players** – the GM's jobs on players' Play tabs (title, Johnson, pay, deadline, brief, objectives;
      never twists); the GM can hide a job.
- [x] **Loot drops** – suggested from downed enemies' stat blocks; items to one runner, nuyen split; accepted onto
      sheets.
- [x] **Contacts in play** – Ask roll (Influence + Charisma + Loyalty), favors counter, quick notes.
- [x] **Rules search** – ranked search over the app's summaries, book items and book sections, in a panel over any
      page (⌘K / Ctrl+K), with full-screen pages.
- [x] **Safer device switching** – warnings when changes aren't on Drive or may be stale; one-tap cleanup of
      "(other version)" copies.
- [x] **Battle map** – a grid per encounter with walls, areas, circles, labels and tokens; measuring with range
      bands; shown live to players.
- [x] **Sketch pad** – per campaign: pen, lines, boxes, labels; shown to players when the GM presses Show.
- [x] **Lifestyle and downtime** – rent that runs out as time passes; a Downtime dialog for rent, Heat, Reputation,
      side work, favors, healing and training; logged with the sessions.
- [x] **"What changed" since last session** – a snapshot at the end of each session; the campaign page and the GM's
      runner cards show nuyen, karma, ratings, Heat, damage and items bought, learned or lost since.
- [x] **Job generator and NPC quick-maker** – Generate in Jobs (kind, employer, Johnson, meet, target, place, brief,
      objectives, twist, pay by the book's 5,000¥ guide); Quick NPC in Cast (name, street name, look, quirk, wants,
      rough stats by Professional Rating or a book stat block); every part can be rolled again.
- [x] **Karma shop** – spend karma between runs at the book's prices (attributes, skills, specializations,
      qualities, spells), logged in the karma history.
- [x] **Initiation and submersion** – 10 + grade karma; raises the Magic/Resonance limit above 6 and gives
      metamagics/echoes.
- [x] **Healing between runs** – first aid, medkit and natural healing rolls in the end-session dialog.
- [x] **Commlink import for mages, deckers and riggers** – read best-effort from Roll20's SR6 field names; no real
      exports to test with, so anything in an unexpected shape is skipped (never a crash) and the import report says
      to check spells, powers, vehicles and Matrix gear.
- [x] **Printable sheet** – a print/PDF view of the character sheet.
- [x] **Jump menu for the Edit tab** – it's a long page.
- [x] **"New version available" banner** – so nobody needs Cmd+Shift+R after an update.

## Ideas from looking at other tools (2026-11)

- [ ] **Install on the phone and work offline** – an installable app (PWA) that keeps working when the table's wifi
      drops.
- [x] **Shopping with Availability** – shop/Matrix with delivery days and license checks, or contacts (Connection,
      Heat vs Loyalty, finder's fee, rush); orders arrive with downtime; the GM can say OK or no.
- [x] **Players see their team** – part of the campaign page: teammates' damage, statuses, Edge, initiative and a
      short sheet.
- [x] **Campaign page and sessions in campaigns** – players get a campaign page (runner, session, team, jobs, map,
      sketch, handouts, downtime, shop); the GM starts and ends the session; one runner per campaign; older session
      logs moved into the runner's campaign; the Play tab leads there.
- [ ] **Choose the books per campaign** – the GM picks which books are in use; the rest is hidden.
- [ ] **Drugs and consumables** – duration, crash and the optional addiction test (SWC p. 155).
- [x] **Legwork board** – questions per job with levels by hits (CRB p. 50); players dig in (contact, Matrix
      search, other) from the campaign page; the GM shows what was found.
- [ ] **Chases** – range track, vehicles, chase actions per round and crashes (Double Clutch).
- [ ] **Campaign calendar** – an in-game date that runs and downtime move forward; rent, lying low and healing
      follow game time.
- [ ] **Dice stats and awards** – luckiest roll, glitches, Edge burned; a recap card at the end of a campaign.
- [x] **In-character chat** – the commlink on the campaign page: team messages, whispers, the GM as any cast member;
      legwork rolls show up there.
- [x] **Phone call for whispers** – when the GM whispers to one runner (e.g. a tip from a contact), a commlink
      "incoming call" pops up on that player's screen, on any page, silently; answer to read it.

## How to ship

- When something players will notice ships, add an entry at the top of `src/changelog.ts` (next id). It shows once
  in "What's new" after the update.

## Your ideas

- [ ]
