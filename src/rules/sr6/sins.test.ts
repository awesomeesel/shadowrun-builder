import { describe, expect, it } from 'vitest'
import { CharacterSchema, LicenseSchema, SinSchema } from '../../model/character'
import { licensesOn, licenseUsable, setSin, sinToBurn } from './sins'

const runner = () =>
  CharacterSchema.parse({
    heat: 10,
    sins: [
      SinSchema.parse({ id: 'real', name: 'Jo Doe', rating: 0 }),
      SinSchema.parse({ id: 'cheap', name: 'Jack Smith', rating: 2 }),
      SinSchema.parse({ id: 'good', name: 'Kim Lee', rating: 4 }),
    ],
    licenses: [
      LicenseSchema.parse({ name: 'Concealed carry', sin: 'jack smith', rating: 2 }),
      LicenseSchema.parse({ name: 'Driver', sin: 'Kim Lee', rating: 4 }),
    ],
  })

describe('SINs in play', () => {
  it('old SINs load as clean and not in use', () => {
    expect(SinSchema.parse({ name: 'Old' })).toMatchObject({ status: 'clean', inUse: false })
  })

  it('uses one identity at a time', () => {
    let c = setSin(runner(), 'cheap', { inUse: true })
    c = setSin(c, 'good', { inUse: true })
    expect(c.sins.filter((s) => s.inUse).map((s) => s.id)).toEqual(['good'])
  })

  it('burns the lowest-rated fake SIN, and its licenses stop working', () => {
    const c = runner()
    expect(sinToBurn(c)?.id).toBe('cheap')
    const burned = setSin(c, 'cheap', { status: 'burned' })
    expect(sinToBurn(burned)?.id).toBe('good')
    const carry = licensesOn(burned, burned.sins[1])
    expect(carry.map((l) => l.name)).toEqual(['Concealed carry'])
    expect(licenseUsable(burned, carry[0])).toBe(false)
    expect(licenseUsable(burned, burned.licenses[1])).toBe(true)
  })
})
