import { createContext } from 'react'
import type { VariableWriter } from './types'

/**
 * Writes internal variables for scripts (`ctx.setVar`). Preview and runtime
 * provide it with their own session; elsewhere it is null and scripts get an error.
 */
export const VariableWriterContext = createContext<VariableWriter | null>(null)
