import { paths } from '@/constants/routes'

/** Opens the saved design of a screen in a new tab, after pending edits are saved. */
export function openScreenPreview(screenId: string, onBeforePreview?: () => Promise<unknown> | void) {
  // Open the tab inside the click so the browser does not block it; its address is set after the save.
  const previewTab = window.open('about:blank', '_blank')
  void Promise.resolve(onBeforePreview?.()).finally(() => {
    const url = new URL(paths.preview(screenId), window.location.origin).toString()
    if (previewTab) previewTab.location.href = url
    else window.open(url, '_blank')
  })
}
