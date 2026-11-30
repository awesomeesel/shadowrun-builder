import { BarChart3, Coins, NotebookPen, SlidersHorizontal, Target, UserRound } from 'lucide-react'
import { MentionField } from '../../notes/MentionField'
import { maximumReason, naturalMaximum, unnamedExceptional } from '../../rules/sr6/limits'
import { BonusEditor } from '../../components/BonusEditor'
import { computeDerived, explainDerived, formatParts } from '../../rules/sr6/derived'
import { noAutofill, noAutofillField } from '../../components/noAutofill'
import { useRef, useState } from 'react'
import { Link, useOutletContext } from 'react-router'
import { JumpMenu } from '../../components/JumpMenu'
import { Field, NumberInput, Section } from '../../components/ui'
import type { Character } from '../../model/character'
import {
  ATTRIBUTE_LABELS,
  MENTAL_ATTRIBUTES,
  PHYSICAL_ATTRIBUTES,
  SPECIAL_ATTRIBUTES,
  type AttributeId,
} from '../../rules/sr6/attributes'
import { METATYPE_IDS, METATYPES } from '../../rules/sr6/metatypes'
import { SKILLS, SKILLS_BY_ID } from '../../rules/sr6/skills'
import type { CharacterContext, Update } from './CharacterPage'
import {
  AugmentationsSection,
  ComplexFormsSection,
  MagicSection,
  MatrixDevicesSection,
  ProgramsSection,
  VehiclesSection,
  ContactsSection,
  EssenceInput,
  GearSection,
  IdentitySection,
  KnowledgeSection,
  QualitiesSection,
  WeaponsSection,
} from './EditLists'

export function EditTab() {
  const { character, update } = useOutletContext<CharacterContext>()
  const page = useRef<HTMLDivElement>(null)
  return (
    <>
      <JumpMenu container={page} />
      <div ref={page} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <BasicsSection character={character} update={update} />
        {character.mode === 'build' ? (
          <section className="card p-4 text-sm text-muted">
            Attributes, skills, karma and nuyen are managed on the{' '}
            <Link to="../build" relative="path" className="text-accent hover:underline">
              Build
            </Link>{' '}
            tab until the build is finished.
          </section>
        ) : (
          <>
            <AttributesSection character={character} update={update} />
            <SkillsSection character={character} update={update} />
          </>
        )}
        <QualitiesSection character={character} update={update} />
        <WeaponsSection character={character} update={update} />
        <GearSection character={character} update={update} />
        <ContactsSection character={character} update={update} />
        <KnowledgeSection character={character} update={update} />
        <IdentitySection character={character} update={update} />
        <AugmentationsSection character={character} update={update} />
        <AdjustmentsSection character={character} update={update} />
        {(character.attributes.magic > 0 || character.spells.length > 0 || character.adeptPowers.length > 0) && (
          <MagicSection character={character} update={update} />
        )}
        {(character.attributes.resonance > 0 || character.complexForms.length > 0) && (
          <ComplexFormsSection character={character} update={update} />
        )}
        <MatrixDevicesSection character={character} update={update} />
        <ProgramsSection character={character} update={update} />
        <VehiclesSection character={character} update={update} />
        {character.mode !== 'build' && <ResourcesSection character={character} update={update} />}
        <Section title="Notes" icon={<NotebookPen className="size-4" />} className="lg:col-span-2">
          <MentionField
            className="min-h-32"
            placeholder="Background, goals, people and places (write @ before a name to keep track of it)."
            value={character.notes}
            onChange={(notes) => update((c) => ({ ...c, notes }))}
          />
        </Section>
      </div>
    </>
  )
}

export function BasicsSection({
  character,
  update,
  showMetatype = true,
}: {
  character: Character
  update: Update
  showMetatype?: boolean
}) {
  const textField = (key: 'name' | 'realName' | 'playerName' | 'concept' | 'gender' | 'age', label: string) => (
    <Field label={label}>
      <input
        {...noAutofill}
        className="input w-full"
        value={character[key]}
        onChange={(e) => {
          const value = e.target.value
          update((c) => ({ ...c, [key]: value }))
        }}
      />
    </Field>
  )

  function onPortrait(file: File | undefined) {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const portrait = reader.result as string
      update((c) => ({ ...c, portrait }))
    }
    reader.readAsDataURL(file)
  }

  return (
    <Section title="Basics" icon={<UserRound className="size-4" />}>
      <div className="flex gap-4">
        <label className="group relative grid size-24 shrink-0 cursor-pointer place-items-center overflow-hidden rounded border border-line bg-white/[0.03] text-xs text-muted">
          {character.portrait ? (
            <img src={character.portrait} alt="Portrait" className="size-full object-cover" />
          ) : (
            'Add portrait'
          )}
          <input type="file" accept="image/*" hidden onChange={(e) => onPortrait(e.target.files?.[0])} />
        </label>
        <div className="grid flex-1 gap-3">
          {textField('name', 'Street name')}
          {textField('realName', 'Real name')}
        </div>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {textField('concept', 'Concept')}
        {textField('playerName', 'Player')}
        {showMetatype && (
          <Field label="Metatype">
            <select
              {...noAutofillField}
              className="input w-full"
              value={character.metatype}
              onChange={(e) => {
                const metatype = e.target.value as Character['metatype']
                update((c) => ({ ...c, metatype }))
              }}
            >
              {METATYPE_IDS.map((m) => (
                <option key={m} value={m}>
                  {METATYPES[m].name}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {textField('gender', 'Gender')}
        {textField('age', 'Age')}
        <Field label="Height (cm)">
          <NumberInput value={character.height} min={0} onChange={(height) => update((c) => ({ ...c, height }))} />
        </Field>
        <Field label="Weight (kg)">
          <NumberInput value={character.weight} min={0} onChange={(weight) => update((c) => ({ ...c, weight }))} />
        </Field>
      </div>
    </Section>
  )
}

function AttributesSection({ character, update }: { character: Character; update: Update }) {
  const group = (ids: readonly AttributeId[]) =>
    ids.map((attribute) => {
      const max = naturalMaximum(character, attribute)
      const value = character.attributes[attribute]
      return (
        <Field
          key={attribute}
          label={`${ATTRIBUTE_LABELS[attribute].name} (max ${max})`}
          hint={value > max ? `Above the ${maximumReason(character, attribute)} of ${max}` : undefined}
        >
          <NumberInput
            value={value}
            min={0}
            className={value > max ? 'border-danger text-danger' : ''}
            onChange={(v) => update((c) => ({ ...c, attributes: { ...c.attributes, [attribute]: v } }))}
          />
        </Field>
      )
    })

  return (
    <Section title="Attributes" icon={<BarChart3 className="size-4" />}>
      {unnamedExceptional(character) > 0 && (
        <p className="mb-3 rounded-lg border border-amber/40 bg-amber/10 px-3 py-2 text-xs text-amber">
          Which attribute is your Exceptional Attribute for? Put it in the quality’s name, like “Exceptional Attribute
          (Agility)”, and that attribute’s maximum goes up by 1 (CRB p. 71).
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {group(PHYSICAL_ATTRIBUTES)}
        {group(MENTAL_ATTRIBUTES)}
        {group(SPECIAL_ATTRIBUTES)}
        <Field label="Essence">
          <EssenceInput character={character} update={update} />
        </Field>
      </div>
    </Section>
  )
}

function SkillsSection({ character, update }: { character: Character; update: Update }) {
  const [adding, setAdding] = useState('')
  const available = SKILLS.filter((s) => !character.skills.some((cs) => cs.skillId === s.id))

  function patchSkill(skillId: string, patch: Partial<Character['skills'][number]>) {
    update((c) => ({ ...c, skills: c.skills.map((s) => (s.id === skillId ? { ...s, ...patch } : s)) }))
  }

  return (
    <Section title="Skills" icon={<Target className="size-4" />}>
      {character.skills.length === 0 && <p className="mb-3 text-sm text-muted">No skills yet.</p>}
      <ul className="mb-3 grid gap-2">
        {character.skills.map((skill) => {
          const def = SKILLS_BY_ID.get(skill.skillId)
          return (
            <li key={skill.id} className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-sm sm:w-36 sm:flex-none">
                {def?.name ?? skill.skillId}
                {def && <span className="ml-1 text-xs text-muted">· {ATTRIBUTE_LABELS[def.attribute].name}</span>}
              </span>
              <NumberInput
                value={skill.rating}
                min={0}
                className="!w-16"
                onChange={(rating) => patchSkill(skill.id, { rating })}
              />
              <input
                {...noAutofill}
                className="input order-last basis-full sm:order-none sm:basis-auto sm:flex-1"
                placeholder="Specialization"
                value={skill.specialization}
                onChange={(e) => patchSkill(skill.id, { specialization: e.target.value })}
              />
              <button
                className="px-2 text-muted hover:text-danger"
                aria-label={`Remove ${def?.name ?? 'skill'}`}
                onClick={() => update((c) => ({ ...c, skills: c.skills.filter((s) => s.id !== skill.id) }))}
              >
                ✕
              </button>
            </li>
          )
        })}
      </ul>
      {available.length > 0 && (
        <select
          {...noAutofillField}
          className="input w-full"
          value={adding}
          onChange={(e) => {
            const skillId = e.target.value
            setAdding('')
            if (!skillId) return
            update((c) => ({
              ...c,
              skills: [...c.skills, { id: crypto.randomUUID(), skillId, rating: 1, specialization: '', expertise: '' }],
            }))
          }}
        >
          <option value="">+ Add skill…</option>
          {available.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      )}
    </Section>
  )
}

function ResourcesSection({ character, update }: { character: Character; update: Update }) {
  return (
    <Section title="Resources" icon={<Coins className="size-4" />}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Field label="Nuyen (¥)">
          <NumberInput value={character.nuyen} onChange={(nuyen) => update((c) => ({ ...c, nuyen }))} />
        </Field>
        <Field label="Karma available">
          <NumberInput
            value={character.karma.available}
            onChange={(available) => update((c) => ({ ...c, karma: { ...c.karma, available } }))}
          />
        </Field>
        <Field label="Career karma">
          <NumberInput
            value={character.karma.career}
            onChange={(career) => update((c) => ({ ...c, karma: { ...c.karma, career } }))}
          />
        </Field>
        <Field label="Heat">
          <NumberInput value={character.heat} min={0} onChange={(heat) => update((c) => ({ ...c, heat }))} />
        </Field>
        <Field label="Reputation">
          <NumberInput value={character.reputation} onChange={(reputation) => update((c) => ({ ...c, reputation }))} />
        </Field>
      </div>
    </Section>
  )
}

/**
 * The numbers augmented runners ask about most, with where each comes from,
 * and a place for bonuses that don't belong to one augmentation or power.
 */
function AdjustmentsSection({ character, update }: { character: Character; update: Update }) {
  const d = computeDerived(character)
  const parts = explainDerived(character)
  const rows: [string, number, string][] = [
    ['Defense Rating', d.defenseRating, formatParts(parts.defenseRating)],
    ['Unarmed Attack Rating', d.unarmedAttackRating, formatParts(parts.unarmedAttackRating)],
    ['Physical boxes', d.physicalMonitor.boxes, formatParts(parts.physicalBoxes)],
    ['Stun boxes', d.stunMonitor.boxes, formatParts(parts.stunBoxes)],
  ]
  return (
    <Section title="Combat numbers & adjustments" icon={<SlidersHorizontal className="size-4" />}>
      <dl className="mb-4 grid gap-1.5 text-sm">
        {rows.map(([label, value, how]) => (
          <div key={label} className="flex flex-wrap items-baseline gap-x-2">
            <dt className="w-44 shrink-0 text-muted">{label}</dt>
            <dd className="font-display text-lg text-accent tabular-nums">{value}</dd>
            <dd className="min-w-0 basis-full text-xs text-muted sm:basis-auto">= {how}</dd>
          </div>
        ))}
      </dl>
      <p className="mb-2 text-xs text-muted">
        Bonuses from an augmentation or adept power belong on that item (Augmentations above), so they come and go with
        it. Use this for anything else: gear, a quality, a GM ruling.
      </p>
      <BonusEditor value={character.adjustments} onChange={(adjustments) => update((c) => ({ ...c, adjustments }))} />
    </Section>
  )
}
