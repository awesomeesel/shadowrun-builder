import { Fragment } from 'react'
import { MENTION_CLASS } from './labels'
import { findMentions } from './mentions'
import { useMentionScope } from './scope'

/** Text with its @-names in the mention colour, for notes shown rather than edited. */
export function MentionText({ text }: { text: string }) {
  const { register } = useMentionScope()
  const mentions = findMentions(
    text,
    register.map((e) => e.name),
  )
  if (!mentions.length) return <>{text}</>
  const parts = []
  let at = 0
  for (const [i, m] of mentions.entries()) {
    if (m.start > at) parts.push(<Fragment key={`t${i}`}>{text.slice(at, m.start)}</Fragment>)
    parts.push(
      <span key={`m${i}`} className={MENTION_CLASS}>
        {text.slice(m.start, m.end)}
      </span>,
    )
    at = m.end
  }
  if (at < text.length) parts.push(<Fragment key="end">{text.slice(at)}</Fragment>)
  return <>{parts}</>
}
