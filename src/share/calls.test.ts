import { describe, expect, it } from 'vitest'
import type { Campaign, ChatMessage } from '../db/db'
import { incomingCalls } from './calls'

const campaign = { id: 'room', role: 'player', characterIds: ['me'], name: 'Seattle' } as Campaign
const now = Date.parse('2080-01-01T20:00:00Z')
const msg = (id: string, change: Partial<ChatMessage>): ChatMessage =>
  ({
    id,
    roomId: 'room',
    messageId: id,
    author: 'gm',
    createdAt: '2080-01-01T19:59:00Z',
    from: { kind: 'npc', name: 'Mama Yu' },
    text: 'Psst.',
    to: 'me',
    ...change,
  }) as ChatMessage

describe('incoming calls', () => {
  it('rings for new whispers from the GM or the cast to my runner only', () => {
    const calls = incomingCalls(
      [
        msg('call', {}),
        msg('gm', { from: { kind: 'gm', name: 'GM' }, createdAt: '2080-01-01T19:59:30Z' }),
        msg('team', { to: undefined }),
        msg('other', { to: 'someone-else' }),
        msg('runner', { from: { kind: 'runner', name: 'Bo', characterId: 'bo' } }),
        msg('old', { createdAt: '2080-01-01T10:00:00Z' }),
      ],
      [campaign],
      { since: '2080-01-01T12:00:00Z', now, readAt: () => '' },
    )
    expect(calls.map((c) => c.message.id)).toEqual(['call', 'gm'])
  })

  it('stays quiet for whispers already read, before calls started, or in a closed campaign', () => {
    const options = { since: '2080-01-01T12:00:00Z', now, readAt: () => '' }
    expect(incomingCalls([msg('read', {})], [campaign], { ...options, readAt: () => '2080-01-01T19:59:30Z' })).toEqual(
      [],
    )
    expect(incomingCalls([msg('early', {})], [campaign], { ...options, since: '2080-01-01T19:59:30Z' })).toEqual([])
    expect(incomingCalls([msg('closed', {})], [{ ...campaign, closed: true }], options)).toEqual([])
  })
})

describe('missed calls', () => {
  it('keeps ignored calls until the message is read in the commlink', async () => {
    const { missedCalls } = await import('./calls')
    const messages = [
      msg('a', { createdAt: '2080-01-01T19:00:00Z' }),
      msg('b', { createdAt: '2080-01-01T19:30:00Z' }),
      msg('c', { createdAt: '2080-01-01T19:45:00Z' }),
    ]
    const missed = new Set(['a', 'b'])
    expect(missedCalls(messages, missed, '').map((m) => m.id)).toEqual(['b', 'a'])
    expect(missedCalls(messages, missed, '2080-01-01T19:10:00Z').map((m) => m.id)).toEqual(['b'])
    expect(missedCalls(messages, missed, '2080-01-01T19:50:00Z')).toEqual([])
  })
})
