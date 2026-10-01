/** Reusable component of a project as returned by `/projects/:projectId/symbols`. */
export interface ProjectSymbol {
  id: string
  projectId: string
  name: string
  category: string | null
  description: string | null
  /** See `SymbolDefinition`; validated with `parseSymbolDefinition` before use. */
  definition: unknown
  revision: number
  createdAt: string
  updatedAt: string
}

export interface ProjectSymbolInput {
  name: string
  category?: string
  description?: string
  definition: unknown
}

export interface SaveProjectSymbolInput extends ProjectSymbolInput {
  /** Updates the symbol when set; `revision` must then be the one last read. */
  id?: string
  revision?: number
}
