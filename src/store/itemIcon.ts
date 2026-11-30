import {
  Axe,
  Binoculars,
  Bike,
  Bomb,
  Bone,
  Bot,
  Car,
  Cpu,
  Crosshair,
  Dna,
  Ear,
  Eye,
  Glasses,
  Hand,
  HeartPulse,
  KeyRound,
  Laptop,
  Package,
  Plane,
  Radio,
  Rocket,
  Ship,
  Shirt,
  ShieldHalf,
  Smartphone,
  Sword,
  Syringe,
  Target,
  Truck,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import type { CatalogEntry } from '../db/db'

/** Colors per kind of item, for the tiles' glow. */
export const KIND_COLORS: Record<string, string> = {
  weapon: '#ff4d6d',
  armor: '#4dabf7',
  gear: '#ffd43b',
  augmentation: '#b197fc',
  matrixDevice: '#38d9a9',
  vehicle: '#ff922b',
}

/** An icon for an item, from its kind and the book's section name. */
export function itemIcon(entry: Pick<CatalogEntry, 'kind' | 'category' | 'name'>): LucideIcon {
  const text = `${entry.category} ${entry.name}`.toLowerCase()
  switch (entry.kind) {
    case 'weapon':
      if (/blade|knife|sword|katana|machete/.test(text)) return Sword
      if (/club|axe|hammer|staff|baton/.test(text)) return Axe
      if (/grenade|explosive|mine/.test(text)) return Bomb
      if (/launcher|missile|rocket/.test(text)) return Rocket
      if (/bow|crossbow|throw/.test(text)) return Target
      if (/taser|stun|exotic/.test(text)) return Zap
      return Crosshair
    case 'armor':
      return /cloth|jacket|coat|suit|vest/.test(text) ? Shirt : ShieldHalf
    case 'augmentation':
      if (/eye|optic|vision/.test(text)) return Eye
      if (/ear|audio|hearing|balance/.test(text)) return Ear
      if (/\barm\b|\bleg\b|limb|hand|foot|torso|skull/.test(text)) return Hand
      if (/bone|skelet|lacing/.test(text)) return Bone
      if (/bio|gene|culture|symbiot/.test(text)) return Dna
      if (/head|data|cyberdeck|jack|brain/.test(text)) return Cpu
      return Syringe
    case 'matrixDevice':
      if (/deck/.test(text)) return Laptop
      if (/rcc|rigger/.test(text)) return Radio
      return Smartphone
    case 'vehicle':
      if (/drone/.test(text)) return Bot
      if (/bike|motorcycle/.test(text)) return Bike
      if (/truck|van|bus/.test(text)) return Truck
      if (/boat|ship|water/.test(text)) return Ship
      if (/plane|jet|heli|rotor|aircraft|vtol|lta/.test(text)) return Plane
      return Car
    default:
      if (/medkit|medic|stim|patch|drug|trauma/.test(text)) return HeartPulse
      if (/goggle|glasses|contact|lens/.test(text)) return Glasses
      if (/binocular|scope|sensor|camera|detector/.test(text)) return Binoculars
      if (/sin|license|id\b|lock|key|maglock/.test(text)) return KeyRound
      return Package
  }
}
