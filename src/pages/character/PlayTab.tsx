import type { LiveSession } from '../../db/db'
import type { Character } from '../../model/character'
import { ATTRIBUTE_IDS, ATTRIBUTE_LABELS, type AttributeId } from '../../rules/sr6/attributes'
import { combinePool, pairFormula, skillFormula, type FirstPart } from '../../rules/sr6/combine'
import { SKILLS, SKILLS_BY_ID } from '../../rules/sr6/skills'
import { HandoutsSection } from '../../share/Handouts'
import {
  ArrowLeftRight,
  CalendarClock,
  Dices,
  Flag,
  HeartPulse,
  Minus,
  NotebookPen,
  Play,
  Plus,
  ShieldAlert,
  Sparkles,
  ShoppingCart,
  Store,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { keepDriveSignedIn } from '../../cloud/cloud'
import { RollResult } from '../../components/Dice'
import { noAutofill, noAutofillField } from '../../components/noAutofill'
import { MonitorTrack, Stat } from '../../components/sheetParts'
import { Section } from '../../components/ui'
import { computeDerived, ownedSkillPools } from '../../rules/sr6/derived'
import { formatInitiative, formatPool } from '../../rules/sr6/format'
import {
  EDGE_BOOSTS,
  EDGE_POOL_BOOST_COST,
  MAX_EDGE_GAIN_PER_ROUND,
  boostRoll,
  recordRoll,
  rollPool,
  startCombat,
  campaignSessions,
  startSession,
  sustainPenalty,
  type EdgeBoost,
  type Roll,
} from '../../rules/sr6/play'
import type { CharacterContext } from './CharacterPage'
import { AttackSection } from './play/AttackSection'
import { AttackVsDefense } from './play/AttackVsDefense'
import { CombatSection } from './play/CombatSection'
import { BattleMapView } from './play/BattleMapView'
import { SketchView } from './play/SketchView'
import { ContactsSection } from './play/ContactsSection'
import { PlayerJobs } from './play/PlayerJobs'
import { CompanionsSection } from './play/CompanionsSection'
import { DamageDialog } from './play/DamageDialog'
import { DowntimeDialog } from './play/DowntimeDialog'
import { KarmaSwapDialog } from './play/KarmaSwap'
import { OrdersList } from './play/Orders'
import { SinsSection } from './play/SinsSection'
import { ShopDialog } from './play/ShopDialog'
import { WhatChanged } from './play/WhatChanged'
import { changesSinceLastSession } from '../../rules/sr6/changes'
import { EndSessionDialog } from './play/EndSessionDialog'
import { HealDialog } from './play/HealDialog'
import { MatrixPlay } from './play/MatrixPlay'
import { LedgerList, MoneySection } from './play/Money'
import { ReadyCheck } from './play/ReadyCheck'
import { SessionLog } from './play/SessionLog'
import { SpellsSection } from './play/SpellsSection'
import type { QuickPool } from './play/types'
import { VehiclesSection } from './play/VehiclesSection'
import { StatusList } from './play/StatusList'
import { QuickNote } from './play/QuickNote'
import { SessionNotes } from './play/SessionNotes'
import { EdgeActions } from './play/EdgeActions'
import { NewPlayerTips, QualityReminders } from './play/Guidance'
import { HelpButton } from '../../components/Help'
import { PLAY_HELP, SKILL_HELP } from '../../rules/sr6/help'

/** Edge can never be above 7 (p. 45). */
const MAX_EDGE = 7

/** Where play happens: the campaign the runner plays in, and the GM's session there tonight. */
export interface PlayPlace {
  campaignId: string
  /** The GM's session, while it runs. */
  live: LiveSession | null
}

/**
 * The at-the-table view: damage, Edge, combat, attacks, dice and money, wrapped
 * in a session. Lives on the campaign page.
 */
export function PlayArea({ character, update, place }: CharacterContext & { place: PlayPlace }) {
  const [downtime, setDowntime] = useState(false)
  return (
    <>
      {character.play.session ? (
        <ActiveSession character={character} update={update} onDowntime={() => setDowntime(true)} place={place} />
      ) : (
        <NoSession character={character} update={update} onDowntime={() => setDowntime(true)} place={place} />
      )}
      {downtime && (
        <DowntimeDialog
          character={character}
          update={update}
          campaignId={place.campaignId}
          onClose={() => setDowntime(false)}
        />
      )}
    </>
  )
}

function NoSession({
  character,
  update,
  onDowntime,
  place,
}: CharacterContext & { onDowntime: () => void; place: PlayPlace }) {
  const played = campaignSessions(character, place.campaignId).filter((r) => r.kind === 'session').length
  const [title, setTitle] = useState(`Session ${played + 1}`)
  const live = place.live
  const [healing, setHealing] = useState(false)
  const [shopping, setShopping] = useState(false)
  const [swapping, setSwapping] = useState(false)
  return (
    <div className="grid gap-4">
      <section className="card relative overflow-hidden p-6">
        <div className="pointer-events-none absolute -top-16 -right-16 size-56 rounded-full bg-neon/15 blur-3xl" />
        <h2 className="font-display text-2xl">Ready for a run?</h2>
        <p className="mt-1 mb-4 max-w-xl text-sm text-muted">
          {live
            ? `The GM has started “${live.title}”. Join it to get the play screen for damage, Edge, combat, attacks, dice and money.`
            : 'Join the GM’s session when it starts, or start one yourself. You get a play screen for damage, Edge, combat, attacks, dice and money; when it ends, a summary goes into the campaign’s log.'}
        </p>
        <ReadyCheck character={character} update={update} onHeal={() => setHealing(true)} onDowntime={onDowntime} />
        {character.play.statuses.length > 0 && <StatusList character={character} update={update} />}
        {character.play.orders.length > 0 && (
          <div className="mt-4">
            <OrdersList character={character} update={update} />
          </div>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          {live ? (
            <button
              className="btn btn-primary px-4 py-2"
              onClick={() => {
                keepDriveSignedIn()
                update((c) =>
                  startSession(c, live.title, new Date(), { campaignId: place.campaignId, gmSessionId: live.id }),
                )
              }}
            >
              <Play className="size-4" /> Join “{live.title}”
            </button>
          ) : (
            <>
              <input
                {...noAutofill}
                className="input min-w-0 flex-1 py-2 sm:max-w-xs"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                aria-label="Session name"
              />
              <button
                className="btn btn-primary px-4 py-2"
                onClick={() => {
                  keepDriveSignedIn()
                  update((c) => startSession(c, title.trim(), new Date(), { campaignId: place.campaignId }))
                }}
                title="Start on your own; the GM can start one for everyone from their screen"
              >
                <Play className="size-4" /> Start session
              </button>
            </>
          )}
          <button className="btn px-4 py-2" onClick={onDowntime} title="Time between runs: rent, Heat, side work">
            <CalendarClock className="size-4" /> Downtime…
          </button>
          <button
            className="btn px-4 py-2"
            onClick={() => setShopping(true)}
            title="Buy gear: shops, the Matrix, contacts"
          >
            <ShoppingCart className="size-4" /> Shop…
          </button>
          <Link to={`/store?runner=${character.id}`} className="btn px-4 py-2" title="Browse gear from your books">
            <Store className="size-4" /> Store
          </Link>
          <button
            className="btn px-4 py-2"
            onClick={() => setSwapping(true)}
            title="Swap karma for nuyen, or nuyen for karma"
          >
            <ArrowLeftRight className="size-4" /> Karma ↔ ¥
          </button>
        </div>
      </section>
      {changesSinceLastSession(character) && (
        <section className="card p-4">
          <WhatChanged character={character} />
        </section>
      )}
      <SessionLog character={character} update={update} campaignId={place.campaignId} />
      <LedgerList update={update} entries={character.ledger} title="All money & karma changes" />
      {healing && <HealDialog character={character} update={update} initial="rest" onClose={() => setHealing(false)} />}
      {shopping && <ShopDialog character={character} update={update} onClose={() => setShopping(false)} />}
      {swapping && <KarmaSwapDialog character={character} update={update} onClose={() => setSwapping(false)} />}
    </div>
  )
}

function ActiveSession({
  character,
  update,
  onDowntime,
  place,
}: CharacterContext & { onDowntime: () => void; place: PlayPlace }) {
  const derived = computeDerived(character)
  const wounds = derived.woundModifier
  const session = character.play.session!
  // The GM ended the session this one joined (or started another one).
  const gmEnded = !!session.gmSessionId && (!place.live || place.live.id !== session.gmSessionId)
  const [roll, setRoll] = useState<{ quick: QuickPool; result: Roll; bonus?: number } | null>(null)
  const [ending, setEnding] = useState(false)
  const [hurt, setHurt] = useState(false)
  const [healing, setHealing] = useState(false)
  /** Dice added to (or taken from) the next test, e.g. for cover or a smartlink. */
  const [modifier, setModifier] = useState(0)
  /** The 4-Edge boost: add Edge to the next test and make 6s explode. */
  const [edgeDice, setEdgeDice] = useState(false)
  const edge = character.play.edge ?? derived.attributes.edge
  const combat = character.play.combat

  const setEdge = (value: number) =>
    update((c) => ({ ...c, play: { ...c.play, edge: Math.max(0, Math.min(MAX_EDGE, value)) } }))

  /** Roll, show the result and remember it for the session summary. */
  const doRoll = (quick: QuickPool) => {
    if (quick.initiativeScore !== undefined) {
      const result = rollPool(quick.pool)
      const total = quick.initiativeScore + result.dice.reduce((a, b) => a + b, 0)
      setRoll({ quick, result, bonus: quick.initiativeScore })
      update((c) => {
        const recorded = recordRoll(c, quick.label, result, total)
        if (!quick.startsCombat) return recorded
        return recorded.play.combat
          ? { ...recorded, play: { ...recorded.play, combat: { ...recorded.play.combat, initiative: total } } }
          : startCombat(recorded, total)
      })
      return
    }
    const boosted = edgeDice && edge >= EDGE_POOL_BOOST_COST
    // Wounds and sustained spells lower action tests, not resistance rolls.
    const base = quick.ignoreWounds ? quick.pool : formatPool(quick.pool, wounds + sustainPenalty(character))
    const pool = Math.max(0, base + modifier + (boosted ? derived.attributes.edge : 0))
    const result = rollPool(pool, undefined, { explode: boosted, edge: boosted ? EDGE_POOL_BOOST_COST : 0 })
    const label = [quick.label, modifier ? `${modifier > 0 ? '+' : ''}${modifier}` : '', boosted ? 'Edge' : '']
      .filter(Boolean)
      .join(' · ')
    setRoll({ quick: { ...quick, label }, result })
    setModifier(0)
    setEdgeDice(false)
    update((c) => {
      const recorded = recordRoll(c, label, result)
      if (!boosted) return recorded
      return { ...recorded, play: { ...recorded.play, edge: Math.max(0, edge - EDGE_POOL_BOOST_COST) } }
    })
  }

  const boost = (kind: EdgeBoost, die: number) => {
    if (!roll) return
    const result = boostRoll(roll.result, kind, die)
    if (result === roll.result) return
    setRoll({ ...roll, result })
    update((c) => {
      const recorded = recordRoll(c, roll.quick.label, result, null, true)
      return { ...recorded, play: { ...recorded.play, edge: Math.max(0, edge - EDGE_BOOSTS[kind].cost) } }
    })
  }

  const boostInitiative = () => {
    if (!roll || roll.bonus === undefined) return
    const bonus = roll.bonus + 3
    setRoll({ ...roll, bonus })
    const total = bonus + roll.result.dice.reduce((a, b) => a + b, 0)
    update((c) => {
      const recorded = recordRoll(c, roll.quick.label, roll.result, total, true)
      const fight = roll.quick.startsCombat && recorded.play.combat
      return {
        ...recorded,
        play: {
          ...recorded.play,
          edge: Math.max(0, edge - 1),
          combat: fight ? { ...fight, initiative: total } : recorded.play.combat,
        },
      }
    })
  }

  const gainEdge = () =>
    update((c) => ({
      ...c,
      play: {
        ...c.play,
        edge: Math.min(MAX_EDGE, (c.play.edge ?? edge) + 1),
        combat: c.play.combat && { ...c.play.combat, edgeGained: c.play.combat.edgeGained + 1 },
      },
    }))
  const edgeCapped = !!combat && combat.edgeGained >= MAX_EDGE_GAIN_PER_ROUND

  const [showSums, setShowSums] = useRememberedFlag('shadowrun-builder:show-sums')
  // The target's Defense Rating, if the GM gave it: kept for the next attack on the same target.
  const [targetDefense, setTargetDefense] = useState<number | null>(null)
  const pools: QuickPool[] = [
    {
      label: 'Defense',
      pool: derived.pools.defense,
      help: PLAY_HELP.defense,
      formula: pairFormula(character, 'reaction', 'intuition'),
    },
    {
      label: 'Damage resistance',
      pool: derived.pools.damageResistance,
      ignoreWounds: true,
      help: PLAY_HELP.damageResistance,
      formula: `Body ${derived.pools.damageResistance}`,
    },
    ...(derived.pools.physicalDamageResistance !== derived.pools.damageResistance
      ? [
          {
            label: 'Resist Physical',
            pool: derived.pools.physicalDamageResistance,
            ignoreWounds: true,
            help: PLAY_HELP.damageResistance,
            formula: `Body ${derived.pools.damageResistance} + ${derived.pools.physicalDamageResistance - derived.pools.damageResistance} extra against Physical`,
          },
        ]
      : []),
    // Each skill, and its specialization as its own pool so the +2 isn't forgotten.
    ...ownedSkillPools(character).flatMap((s) => {
      if (s.pool === null) return []
      const help = SKILL_HELP[s.skill.id]
      const spec = s.owned?.specialization.trim()
      const formula = skillFormula(s)
      return [
        { label: s.skill.name, pool: s.pool, help, formula },
        ...(spec && s.specializationPool !== null
          ? [
              {
                label: `↳ ${spec}`,
                pool: s.specializationPool,
                help: PLAY_HELP.specialization,
                formula: `${formula} + 2 (${spec})`,
              },
            ]
          : []),
      ]
    }),
    ...(derived.magic?.spellcasting ? [{ label: 'Spellcasting', pool: derived.magic.spellcasting }] : []),
    ...(derived.resonance?.tasking ? [{ label: 'Tasking', pool: derived.resonance.tasking }] : []),
    {
      label: 'Composure',
      pool: derived.pools.composure,
      help: PLAY_HELP.composure,
      formula: pairFormula(character, 'willpower', 'charisma'),
    },
    {
      label: 'Judge Intentions',
      pool: derived.pools.judgeIntentions,
      help: PLAY_HELP.judgeIntentions,
      formula: pairFormula(character, 'willpower', 'intuition'),
    },
    {
      label: 'Memory',
      pool: derived.pools.memory,
      help: PLAY_HELP.memory,
      formula: pairFormula(character, 'logic', 'intuition'),
    },
    {
      label: 'Lift / Carry',
      pool: derived.pools.liftCarry,
      help: PLAY_HELP.liftCarry,
      formula: pairFormula(character, 'body', 'willpower'),
    },
  ]

  const addTimestamp = () => {
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    update((c) => {
      const s = c.play.session
      if (!s) return c
      const notes = `${s.notes}${s.notes && !s.notes.endsWith('\n') ? '\n' : ''}[${time}] `
      return { ...c, play: { ...c.play, session: { ...s, notes } } }
    })
  }

  return (
    <div className="grid gap-4 pb-64 sm:pb-8 lg:grid-cols-2">
      <section className="card flex flex-wrap items-center gap-3 border-accent/30 p-3 lg:col-span-2">
        <span className="relative flex size-2.5">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-60" />
          <span className="relative inline-flex size-2.5 rounded-full bg-accent" />
        </span>
        <div className="mr-auto min-w-0">
          <div className="truncate font-display text-lg">{session.title || 'Session'}</div>
          <div className="text-xs text-muted">Started {new Date(session.startedAt).toLocaleString()}</div>
          {gmEnded && (
            <div className="text-xs text-amber">The GM has ended the session: end yours when you’re ready.</div>
          )}
        </div>
        <button className="btn" onClick={() => setEnding(true)}>
          <Flag className="size-4" /> End session
        </button>
        <QuickNote
          notes={session.notes}
          onAdd={(text) => {
            const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            update((c) => {
              const s = c.play.session
              if (!s) return c
              const notes = `${s.notes}${s.notes && !s.notes.endsWith('\n') ? '\n' : ''}[${time}] ${text}`
              return { ...c, play: { ...c.play, session: { ...s, notes } } }
            })
          }}
        />
      </section>

      <BattleMapView characterId={character.id} />
      <SketchView characterId={character.id} />

      <NewPlayerTips />

      <Section title="Status" icon={<HeartPulse className="size-4" />}>
        <div className="mb-4 grid grid-cols-3 gap-2">
          <Stat
            label="Initiative"
            value={formatInitiative(derived.initiative)}
            help={<HelpButton entry={PLAY_HELP.initiative} />}
          />
          <Stat
            label="Defense Rating"
            value={derived.defenseRating}
            help={<HelpButton entry={PLAY_HELP.defenseRating} />}
          />
          <Stat
            label="Wounds"
            value={wounds === 0 ? '—' : wounds}
            tone={wounds < 0 ? 'danger' : undefined}
            help={<HelpButton entry={PLAY_HELP.wounds} />}
          />
        </div>
        <div className="grid gap-4">
          <MonitorTrack
            size="large"
            label="Physical"
            help={<HelpButton entry={PLAY_HELP.physical} />}
            monitor={derived.physicalMonitor}
            onChange={(n) => update((c) => ({ ...c, damage: { ...c.damage, physical: n } }))}
          />
          <MonitorTrack
            size="large"
            label="Stun"
            help={<HelpButton entry={PLAY_HELP.stun} />}
            monitor={derived.stunMonitor}
            onChange={(n) => update((c) => ({ ...c, damage: { ...c.damage, stun: n } }))}
          />
          {(derived.physicalMonitor.filled >= derived.physicalMonitor.boxes || derived.overflow.filled > 0) && (
            <MonitorTrack
              size="large"
              label="Overflow"
              monitor={derived.overflow}
              showModifiers={false}
              onChange={(n) => update((c) => ({ ...c, damage: { ...c.damage, overflow: n } }))}
            />
          )}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button className="btn w-full border-danger/40" onClick={() => setHurt(true)}>
            <ShieldAlert className="size-4 text-danger" /> Take damage…
          </button>
          <button className="btn w-full" onClick={() => setHealing(true)}>
            <HeartPulse className="size-4 text-accent" /> Heal…
          </button>
        </div>
        <StatusList character={character} update={update} />
        <div className="mt-5">
          <div className="mb-1.5 flex justify-between text-xs">
            <span className="flex items-center gap-1 text-muted">
              <Sparkles className="size-3.5" /> Edge <HelpButton entry={PLAY_HELP.edge} />
            </span>
            <button className="text-muted hover:text-fg" onClick={() => setEdge(derived.attributes.edge)}>
              Reset to {derived.attributes.edge}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button className="btn size-10 p-0" onClick={() => setEdge(edge - 1)} aria-label="Spend Edge">
              <Minus className="size-4" />
            </button>
            <div className="flex flex-1 justify-center gap-1.5">
              {Array.from({ length: MAX_EDGE }, (_, i) => (
                <button
                  key={i}
                  aria-label={`Set Edge to ${i + 1}`}
                  onClick={() => setEdge(i + 1 === edge ? i : i + 1)}
                  className={`size-6 rotate-45 rounded-sm border transition-all ${
                    i < edge
                      ? 'border-amber bg-amber/80 shadow-[0_0_10px_-2px_var(--color-amber)]'
                      : 'border-line bg-bg'
                  }`}
                />
              ))}
            </div>
            <button
              className="btn size-10 p-0"
              onClick={gainEdge}
              disabled={edge >= MAX_EDGE || edgeCapped}
              aria-label="Gain Edge"
              title={edgeCapped ? `At most ${MAX_EDGE_GAIN_PER_ROUND} Edge can be gained per combat round` : undefined}
            >
              <Plus className="size-4" />
            </button>
          </div>
          {edgeCapped && (
            <p className="mt-1 text-center text-xs text-muted">
              {MAX_EDGE_GAIN_PER_ROUND} Edge gained this round, the most allowed.
            </p>
          )}
        </div>
      </Section>

      <CombatSection character={character} update={update} onRoll={doRoll} />

      <AttackSection character={character} update={update} wounds={wounds} onRoll={doRoll} />

      <EdgeActions character={character} update={update} edge={edge} setEdge={setEdge} />

      <Section title="Roll dice" icon={<Dices className="size-4" />}>
        <p className="mb-3 text-xs text-muted">
          <span className="mr-1 inline-flex items-center gap-0.5 text-fg">
            How a test works <HelpButton entry={PLAY_HELP.howToRoll} />
          </span>
          Tap a pool to roll it; ⓘ says what it’s for.
          {wounds < 0 && ` Your wound modifier (${wounds}) is included, except when soaking.`}
          {character.play.sustained.length > 0 &&
            ` Sustained spells: −${-sustainPenalty(character)} dice (included).`}{' '}
          After the roll you can spend Edge to change it.{' '}
          <button className="text-accent hover:underline" onClick={() => setShowSums(!showSums)}>
            {showSums ? 'Hide sums' : 'Show what’s in each pool'}
          </button>
        </p>
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-bg/40 p-2 text-sm">
          <span className="text-muted">Next roll</span>
          <button className="btn size-8 p-0" onClick={() => setModifier(modifier - 1)} aria-label="One die fewer">
            <Minus className="size-4" />
          </button>
          <span className="w-8 text-center tabular-nums">{modifier > 0 ? `+${modifier}` : modifier}</span>
          <button className="btn size-8 p-0" onClick={() => setModifier(modifier + 1)} aria-label="One die more">
            <Plus className="size-4" />
          </button>
          <span className="text-xs text-muted">dice</span>
          <label
            className={`ml-auto flex items-center gap-1.5 text-xs ${edge < EDGE_POOL_BOOST_COST ? 'opacity-50' : ''}`}
            title="4-Edge boost: add your Edge rating as dice, and 6s explode"
          >
            <input
              type="checkbox"
              className="size-4 accent-amber"
              checked={edgeDice}
              disabled={edge < EDGE_POOL_BOOST_COST}
              onChange={(e) => setEdgeDice(e.target.checked)}
            />
            +{derived.attributes.edge} Edge dice, 6s explode ({EDGE_POOL_BOOST_COST} Edge)
          </label>
        </div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {pools.map((p, i) => (
            <div
              key={`${p.label}-${i}`}
              className="flex items-center rounded-lg border border-line bg-bg/60 hover:border-accent/60"
            >
              <button
                onClick={() => doRoll({ ...p, info: p.info ?? p.formula })}
                className="flex min-w-0 flex-1 items-center justify-between gap-2 py-2 pl-2.5 text-left text-sm"
                title={p.formula}
              >
                {/* Whole names, wrapping onto a second line if they must ("Damage resistance"). */}
                <span className="min-w-0 leading-tight break-words">
                  {p.label}
                  {showSums && p.formula && (
                    <span className="block text-[11px] leading-tight text-muted">{p.formula}</span>
                  )}
                </span>
                <span className="shrink-0 font-display text-base font-semibold text-accent tabular-nums">
                  {p.ignoreWounds ? p.pool : formatPool(p.pool, wounds + sustainPenalty(character))}
                </span>
              </button>
              <HelpButton entry={p.help} className="mx-1" />
              {!p.help && <span className="w-2" />}
            </div>
          ))}
        </div>
        <CombineRoll character={character} penalty={wounds + sustainPenalty(character)} onRoll={doRoll} />
      </Section>

      {(derived.magic?.spellcasting || character.spells.length > 0 || character.play.sustained.length > 0) && (
        <SpellsSection character={character} update={update} />
      )}
      {(derived.magic?.summoning || character.play.companions.some((c) => c.kind === 'spirit')) && (
        <CompanionsSection character={character} update={update} kind="spirit" onRoll={doRoll} />
      )}
      {(derived.resonance?.tasking || character.play.companions.some((c) => c.kind === 'sprite')) && (
        <CompanionsSection character={character} update={update} kind="sprite" onRoll={doRoll} />
      )}
      {/* A plain commlink doesn't need the hacking tools; decks, consoles, programs and living personas do. */}
      {derived.matrix && (derived.matrix.device?.kind !== 'commlink' || character.programs.length > 0) && (
        <MatrixPlay character={character} update={update} matrix={derived.matrix} onRoll={doRoll} />
      )}
      {character.vehicles.length > 0 && <VehiclesSection character={character} update={update} onRoll={doRoll} />}

      <MoneySection character={character} update={update} />

      <ContactsSection character={character} update={update} onRoll={doRoll} />

      <SinsSection character={character} update={update} />

      <QualityReminders character={character} />

      <PlayerJobs characterId={character.id} character={character} update={update} />
      <HandoutsSection characterId={character.id} />

      <Section title="Session notes" icon={<NotebookPen className="size-4" />} className="lg:col-span-2">
        <SessionNotes
          notes={session.notes}
          onChange={(notes) =>
            update((c) => ({ ...c, play: { ...c.play, session: c.play.session && { ...c.play.session, notes } } }))
          }
          onAddTime={addTimestamp}
        />
      </Section>

      {roll && (
        <RollResult
          label={roll.quick.label}
          roll={roll.result}
          bonus={roll.bonus}
          info={roll.quick.info}
          edge={{ available: edge, onBoost: boost, onInitiativeBoost: boostInitiative }}
          extra={
            typeof roll.quick.attackRating === 'number' ? (
              <AttackVsDefense
                key={roll.result.dice.join(',') + roll.quick.label}
                attackRating={roll.quick.attackRating}
                defense={targetDefense}
                setDefense={setTargetDefense}
                canGain={!edgeCapped && edge < MAX_EDGE}
                onGain={gainEdge}
              />
            ) : undefined
          }
          onClose={() => setRoll(null)}
          onReroll={() => doRoll(roll.quick)}
        />
      )}
      {hurt && <DamageDialog character={character} update={update} onClose={() => setHurt(false)} />}
      {healing && <HealDialog character={character} update={update} onClose={() => setHealing(false)} />}
      {ending && (
        <EndSessionDialog
          character={character}
          update={update}
          onClose={() => setEnding(false)}
          onDowntime={onDowntime}
        />
      )}
    </div>
  )
}

/** Roll any number of dice, e.g. for a test the app doesn't know. Wound modifiers aren't added. */
/** A flag kept in this browser (e.g. a view preference), safe where storage is blocked. */
function useRememberedFlag(key: string): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(key) === '1'
    } catch {
      return false
    }
  })
  const set = (value: boolean) => {
    setOn(value)
    try {
      localStorage.setItem(key, value ? '1' : '0')
    } catch {
      // storage blocked: it just isn't remembered
    }
  }
  return [on, set]
}

/**
 * Put a pool together the way the GM calls for it: a skill with any attribute
 * ("Athletics + Strength"), or two attributes ("Logic + Willpower"). With
 * nothing picked it's a plain number of dice, as before.
 */
function CombineRoll({
  character,
  penalty,
  onRoll,
}: {
  character: Character
  /** Wounds and sustained spells, taken off when rolled, so shown taken off too. */
  penalty: number
  onRoll: (quick: QuickPool) => void
}) {
  const [first, setFirst] = useState('')
  const [second, setSecond] = useState<AttributeId | ''>('')
  const [bonus, setBonus] = useState<'' | 'specialization' | 'expertise'>('')
  const [dice, setDice] = useState(6)
  const [extra, setExtra] = useState(0)
  const attributes = ATTRIBUTE_IDS.filter(
    (a) =>
      (a !== 'magic' || character.attributes.magic > 0) && (a !== 'resonance' || character.attributes.resonance > 0),
  )
  const owned = new Set(character.skills.map((s) => s.skillId))
  const firstPart: FirstPart | null = first.startsWith('skill:')
    ? { kind: 'skill', id: first.slice(6) }
    : first.startsWith('attr:')
      ? { kind: 'attribute', id: first.slice(5) as AttributeId }
      : null
  const ownedSkill = firstPart?.kind === 'skill' ? character.skills.find((s) => s.skillId === firstPart.id) : undefined
  const combined = firstPart
    ? combinePool(character, firstPart, second || null, {
        specialization: bonus === 'specialization',
        expertise: bonus === 'expertise',
      })
    : null
  const total = combined ? (combined.pool === null ? null : combined.pool + extra) : dice
  const formula = combined ? `${combined.formula}${extra ? ` ${extra > 0 ? '+' : '−'} ${Math.abs(extra)}` : ''}` : ''
  const label = firstPart
    ? [
        firstPart.kind === 'skill' ? (SKILLS_BY_ID.get(firstPart.id)?.name ?? '') : ATTRIBUTE_LABELS[firstPart.id].name,
        second && ATTRIBUTE_LABELS[second].name,
      ]
        .filter(Boolean)
        .join(' + ')
    : 'Custom roll'

  return (
    <div className="mt-3 grid gap-2 border-t border-line pt-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted">Combine</span>
        <select
          {...noAutofillField}
          className="input min-w-0 flex-1 py-1.5"
          value={first}
          onChange={(e) => {
            setFirst(e.target.value)
            setBonus('')
            setExtra(0)
          }}
          aria-label="Skill or attribute"
        >
          <option value="">Skill or attribute…</option>
          <optgroup label="Your skills">
            {SKILLS.filter((s) => owned.has(s.id)).map((s) => (
              <option key={s.id} value={`skill:${s.id}`}>
                {s.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Attributes">
            {attributes.map((a) => (
              <option key={a} value={`attr:${a}`}>
                {ATTRIBUTE_LABELS[a].name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Other skills (untrained)">
            {SKILLS.filter((s) => !owned.has(s.id)).map((s) => (
              <option key={s.id} value={`skill:${s.id}`}>
                {s.name}
              </option>
            ))}
          </optgroup>
        </select>
        <span className="text-muted">+</span>
        <select
          {...noAutofillField}
          className="input min-w-0 flex-1 py-1.5"
          value={second}
          onChange={(e) => setSecond(e.target.value as AttributeId | '')}
          disabled={!firstPart}
          aria-label="Attribute"
        >
          <option value="">
            {firstPart?.kind === 'skill'
              ? `${ATTRIBUTE_LABELS[SKILLS_BY_ID.get(firstPart.id)?.attribute ?? 'agility'].name} (usual)`
              : 'Attribute…'}
          </option>
          {attributes.map((a) => (
            <option key={a} value={a}>
              {ATTRIBUTE_LABELS[a].name}
            </option>
          ))}
        </select>
      </div>
      {ownedSkill && (ownedSkill.specialization.trim() || ownedSkill.expertise.trim()) && (
        <div className="flex flex-wrap gap-3 text-xs">
          {ownedSkill.specialization.trim() && (
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                className="size-4 accent-accent"
                checked={bonus === 'specialization'}
                onChange={(e) => setBonus(e.target.checked ? 'specialization' : '')}
              />
              {ownedSkill.specialization.trim()} (+2)
            </label>
          )}
          {ownedSkill.expertise.trim() && (
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                className="size-4 accent-accent"
                checked={bonus === 'expertise'}
                onChange={(e) => setBonus(e.target.checked ? 'expertise' : '')}
              />
              {ownedSkill.expertise.trim()} (+3)
            </label>
          )}
        </div>
      )}
      <div className="flex items-center gap-2">
        <span className="mr-auto min-w-0 text-xs text-muted">
          {combined ? (
            combined.pool === null ? (
              <span className="text-amber">{combined.reason}.</span>
            ) : (
              formula
            )
          ) : (
            'Any pool'
          )}
        </span>
        <button
          className="btn size-9 p-0"
          onClick={() => (combined ? setExtra(extra - 1) : setDice(Math.max(1, dice - 1)))}
          aria-label="One die fewer"
        >
          <Minus className="size-4" />
        </button>
        <span className="min-w-6 text-center font-display text-lg tabular-nums">
          {total === null ? '–' : combined ? formatPool(total, penalty) : total}
        </span>
        <button
          className="btn size-9 p-0"
          onClick={() => (combined ? setExtra(extra + 1) : setDice(dice + 1))}
          aria-label="One die more"
        >
          <Plus className="size-4" />
        </button>
        <button
          className="btn btn-primary"
          disabled={total === null || total < 1}
          onClick={() =>
            total !== null &&
            onRoll(
              combined ? { label, pool: total, formula, info: formula } : { label, pool: total, ignoreWounds: true },
            )
          }
        >
          <Dices className="size-4" /> Roll
        </button>
      </div>
    </div>
  )
}
