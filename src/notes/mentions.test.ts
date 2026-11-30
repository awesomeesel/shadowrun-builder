import { describe, expect, it } from 'vitest'
import { buildRegister, findMentions, suggest, typingMention } from './mentions'

describe('@-names', () => {
  it('finds known names with spaces, single new words, and not e-mail addresses', () => {
    const text = 'Met @Mama Yu at the @Tacoma docks. @Rook, a new face. Mail sly@example.com'
    expect(findMentions(text, ['Mama Yu']).map((m) => m.name)).toEqual(['Mama Yu', 'Tacoma', 'Rook'])
    expect(findMentions(text, ['Mama Yu', 'Tacoma docks']).map((m) => m.name)).toEqual([
      'Mama Yu',
      'Tacoma docks',
      'Rook',
    ])
  })

  it('reads a new name of several capitalised words, stopping at a lower-case word or punctuation', () => {
    expect(findMentions('@Lone Star stopped me').map((m) => m.name)).toEqual(['Lone Star'])
    expect(findMentions('the @Tacoma docks').map((m) => m.name)).toEqual(['Tacoma'])
    expect(findMentions('@Rook. Then we left').map((m) => m.name)).toEqual(['Rook'])
  })

  it('matches known names whatever the case, and only whole words', () => {
    expect(findMentions('@mama yu said', ['Mama Yu'])).toEqual([{ name: 'Mama Yu', start: 0, end: 8 }])
    expect(findMentions('@Mama Yusuf', ['Mama Yu']).map((m) => m.name)).toEqual(['Mama Yusuf'])
  })

  it('builds a register of mentions, newest first, with the known names', () => {
    const register = buildRegister(
      [
        { where: 'Session 1', date: '2080-01-01', text: '[20:00] @Mama Yu promised a SIN.\nNothing else.' },
        {
          where: 'Session 2',
          date: '2080-01-08',
          text: 'Asked @mama yu again. Saw @Rook Station on fire.\n@Rook Station is gone.',
        },
      ],
      [
        { name: 'Mama Yu', kind: 'contact', info: 'Fixer' },
        { name: 'Sgt. Ramos', kind: 'contact' },
      ],
    )
    const mama = register.find((e) => e.key === 'mama yu')!
    expect(mama.known?.info).toBe('Fixer')
    expect(mama.mentions.map((m) => m.where)).toEqual(['Session 2', 'Session 1'])
    expect(mama.mentions[1].line).toBe('[20:00] @Mama Yu promised a SIN.')
    expect(register.find((e) => e.key === 'rook station')?.mentions).toHaveLength(2)
    expect(register.find((e) => e.key === 'sgt. ramos')?.mentions).toEqual([])
  })

  it('knows what is being typed after @, and suggests names', () => {
    expect(typingMention('Talked to @Ma', 13)).toEqual({ query: 'Ma', start: 10 })
    expect(typingMention('Talked to @Mama Y', 17)).toEqual({ query: 'Mama Y', start: 10 })
    expect(typingMention('mail me@x', 9)).toBeNull()
    expect(typingMention('@Rook\nnext', 10)).toBeNull()
    expect(suggest(['Mama Yu', 'Sgt. Ramos', 'Yuki'], 'yu')).toEqual(['Yuki', 'Mama Yu'])
  })
})
