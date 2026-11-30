import { createContext, createElement, useContext, useMemo, type ReactNode } from 'react'
import { buildRegister, type KnownName, type NoteSource, type RegisterEntry } from './mentions'

export interface MentionScope {
  register: RegisterEntry[]
}

const Scope = createContext<MentionScope>({ register: [] })

/** The register the note fields on this page suggest from and look up in. */
export function useMentionScope(): MentionScope {
  return useContext(Scope)
}

/** Build a register from these notes and names, for every note field inside. */
export function MentionProvider({
  sources,
  known,
  children,
}: {
  sources: NoteSource[]
  known: KnownName[]
  children: ReactNode
}) {
  const key = JSON.stringify([sources, known])
  // Rebuilt only when a note or a name actually changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const register = useMemo(() => buildRegister(sources, known), [key])
  return createElement(Scope.Provider, { value: { register } }, children)
}
