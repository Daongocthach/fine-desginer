export const widgetKeys = {
  all: ['widgets'] as const,
  screen: (screenId: string) => [...widgetKeys.all, 'screen', screenId] as const,
}
