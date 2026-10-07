const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function readProjectPanelIntent(
  state: unknown,
): 'tags' | 'languages' | 'access' | null {
  if (
    state &&
    typeof state === 'object' &&
    'projectPanel' in state &&
    typeof (state as { projectPanel?: unknown }).projectPanel === 'string'
  ) {
    const panel = (state as { projectPanel: string }).projectPanel
    if (panel === 'tags' || panel === 'languages' || panel === 'access') {
      return panel
    }
  }
  return null
}

export function readReturnScreenId(
  state: unknown,
  projectId: string,
): string | null {
  if (state && typeof state === 'object') {
    const raw = state as Record<string, unknown>
    if (
      raw.returnProjectId === projectId &&
      typeof raw.returnScreenId === 'string' &&
      UUID_REGEX.test(raw.returnScreenId)
    ) {
      return raw.returnScreenId
    }
  }
  return null
}
