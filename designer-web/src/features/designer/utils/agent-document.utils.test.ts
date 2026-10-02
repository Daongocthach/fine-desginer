import { describe, expect, it } from 'vitest'
import { clipboardImageFiles } from './agent-document.utils'

function item(file: File | null, kind = 'file'): DataTransferItem {
  return { kind, type: file?.type ?? 'text/plain', getAsFile: () => file } as unknown as DataTransferItem
}

describe('clipboardImageFiles', () => {
  it('keeps pasted images only and names each one', () => {
    const png = new File(['a'], 'image.png', { type: 'image/png' })
    const jpeg = new File(['b'], 'image.png', { type: 'image/jpeg' })
    const pdf = new File(['c'], 'doc.pdf', { type: 'application/pdf' })
    const items = [item(png), item(null, 'string'), item(pdf), item(jpeg)]

    const files = clipboardImageFiles(
      { items: items as unknown as DataTransferItemList },
      (index) => `Ảnh dán ${index + 1}`,
    )

    expect(files.map((file) => [file.name, file.type])).toEqual([
      ['Ảnh dán 1.png', 'image/png'],
      ['Ảnh dán 2.jpg', 'image/jpeg'],
    ])
  })

  it('returns nothing for a text-only paste', () => {
    expect(clipboardImageFiles({ items: [item(null, 'string')] as unknown as DataTransferItemList }, String)).toEqual(
      [],
    )
  })
})
