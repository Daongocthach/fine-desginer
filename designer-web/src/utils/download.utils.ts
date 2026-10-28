function csvCell(value: unknown) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`
}

/** CSV with a BOM so spreadsheet apps detect UTF-8. */
export function toCsv(headers: readonly unknown[], rows: ReadonlyArray<readonly unknown[]>): string {
  return '﻿' + [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\n')
}

/** Starts a browser download of `content`. */
export function downloadTextFile(content: string, fileName: string, mimeType: string) {
  const url = URL.createObjectURL(new Blob([content], { type: `${mimeType};charset=utf-8` }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
