import { describe, expect, it, vi } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
import {
  calculateImageWidgetGeometry,
  extractImageFiles,
  findDropContainer,
  isContainerType,
  isImageFile,
  uploadAndCreateImageWidgets,
} from './designer-image.utils'

describe('designer-image.utils', () => {
  describe('isImageFile', () => {
    it('identifies image by MIME type', () => {
      expect(isImageFile({ type: 'image/png' })).toBe(true)
      expect(isImageFile({ type: 'image/jpeg' })).toBe(true)
      expect(isImageFile({ type: 'image/webp' })).toBe(true)
      expect(isImageFile({ type: 'text/plain' })).toBe(false)
    })

    it('identifies image by file extension if type is missing', () => {
      expect(isImageFile({ name: 'motor.png' })).toBe(true)
      expect(isImageFile({ name: 'photo.JPG' })).toBe(true)
      expect(isImageFile({ name: 'diagram.webp' })).toBe(true)
      expect(isImageFile({ name: 'doc.pdf' })).toBe(false)
    })
  })

  describe('isContainerType', () => {
    it('matches panel and group types case-insensitively', () => {
      expect(isContainerType('PANEL')).toBe(true)
      expect(isContainerType('panel')).toBe(true)
      expect(isContainerType('GROUP')).toBe(true)
      expect(isContainerType('group')).toBe(true)
      expect(isContainerType('BUTTON')).toBe(false)
      expect(isContainerType(undefined)).toBe(false)
    })

    it('treats a repeater as a container, so dropped widgets become its item template', () => {
      expect(isContainerType('REPEATER')).toBe(true)
      const repeater = {
        id: 'rep',
        type: 'REPEATER',
        x: 0,
        y: 0,
        width: 300,
        height: 200,
        rotation: 0,
        zIndex: 0,
        config: {},
      } satisfies DesignerWidget
      expect(findDropContainer([repeater], { x: 10, y: 10, width: 100, height: 30 })?.id).toBe('rep')
    })
  })

  describe('extractImageFiles', () => {
    it('returns empty array when dataTransfer is null or empty', () => {
      expect(extractImageFiles(null)).toEqual([])
      expect(extractImageFiles(undefined)).toEqual([])
      expect(
        extractImageFiles({
          files: [] as unknown as FileList,
          items: [] as unknown as DataTransferItemList,
        } as unknown as DataTransfer),
      ).toEqual([])
    })

    it('extracts image files from dataTransfer.files', () => {
      const img1 = new File(['content'], 'pump.png', { type: 'image/png' })
      const textFile = new File(['content'], 'notes.txt', { type: 'text/plain' })
      const dt = {
        files: [img1, textFile] as unknown as FileList,
        items: [] as unknown as DataTransferItemList,
      } as unknown as DataTransfer

      const result = extractImageFiles(dt)
      expect(result).toHaveLength(1)
      expect(result[0].name).toBe('pump.png')
    })
  })

  describe('calculateImageWidgetGeometry', () => {
    it('places image at drop center point snapped to grid and within screen bounds', () => {
      const geometry = calculateImageWidgetGeometry({
        naturalWidth: 400,
        naturalHeight: 300,
        targetPoint: { x: 500, y: 400 },
        screenWidth: 1920,
        screenHeight: 1080,
        snapToGrid: true,
        gridSize: 20,
      })

      expect(geometry.width).toBe(400)
      expect(geometry.height).toBe(300)
      // center is (500, 400), width 400 -> x = 500 - 200 = 300
      expect(geometry.x).toBe(300)
      // height 300 -> y = 400 - 150 = 250 -> snapped to grid (20): 260 or 240
      expect(geometry.y % 20).toBe(0)
    })

    it('scales down oversized images while maintaining aspect ratio', () => {
      const geometry = calculateImageWidgetGeometry({
        naturalWidth: 2000,
        naturalHeight: 1000,
        screenWidth: 800,
        screenHeight: 600,
        maxWidth: 600,
        maxHeight: 400,
      })

      // Aspect ratio is 2:1
      expect(geometry.width).toBe(600)
      expect(geometry.height).toBe(300)
    })

    it('clamps coordinates to stay inside the canvas', () => {
      const geometry = calculateImageWidgetGeometry({
        naturalWidth: 200,
        naturalHeight: 100,
        targetPoint: { x: 10, y: 10 },
        screenWidth: 1000,
        screenHeight: 1000,
      })

      expect(geometry.x).toBeGreaterThanOrEqual(0)
      expect(geometry.y).toBeGreaterThanOrEqual(0)
    })
  })

  describe('uploadAndCreateImageWidgets', () => {
    it('uploads image and calls actions.addWidgets with image name and url', async () => {
      const file = new File(['image-bytes'], 'boiler-system.png', { type: 'image/png' })
      const addWidgets = vi.fn()
      const uploadFn = vi.fn().mockResolvedValue({ url: '/uploads/screens/s1/abc.webp' })
      const t = vi.fn((key: string, opts?: { name?: string }) => (opts?.name ? `${key}:${opts.name}` : key))

      const success = await uploadAndCreateImageWidgets({
        files: [file],
        dropPoint: { x: 400, y: 300 },
        screenId: 's1',
        screenWidth: 1920,
        screenHeight: 1080,
        widgets: [] as DesignerWidget[],
        snapToGrid: false,
        gridSize: 10,
        actions: { addWidgets },
        uploadFn,
        t,
      })

      expect(success).toBe(true)
      expect(uploadFn).toHaveBeenCalledWith('s1', file)
      expect(addWidgets).toHaveBeenCalledTimes(1)
      const created = addWidgets.mock.calls[0][0]
      expect(created).toHaveLength(1)
      expect(created[0].type).toBe('IMAGE')
      expect(created[0].name).toBe('boiler-system.png')
      expect(created[0].config.src).toBe('/uploads/screens/s1/abc.webp')
    })

    it('assigns dropped image to parent panel if inside bounds', async () => {
      const file = new File(['image-bytes'], 'sensor.png', { type: 'image/png' })
      const addWidgets = vi.fn()
      const uploadFn = vi.fn().mockResolvedValue({ url: '/uploads/screens/s1/sensor.webp' })
      const t = vi.fn((key: string) => key)

      const panelWidget: DesignerWidget = {
        id: 'panel-1',
        screenId: 's1',
        type: 'PANEL',
        name: 'Main Panel',
        x: 100,
        y: 100,
        width: 800,
        height: 600,
        zIndex: 1,
        visible: true,
        rotation: 0,
        config: {},
      }

      await uploadAndCreateImageWidgets({
        files: [file],
        dropPoint: { x: 300, y: 300 },
        screenId: 's1',
        screenWidth: 1920,
        screenHeight: 1080,
        widgets: [panelWidget],
        actions: { addWidgets },
        uploadFn,
        t,
      })

      const created = addWidgets.mock.calls[0][0]
      expect(created[0].parentWidgetId).toBe('panel-1')
    })
  })
})
