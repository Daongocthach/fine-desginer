import { useState, useEffect } from 'react'
import { useParams } from 'react-router-dom'
import DesignerCanvas from '../features/designer/components/DesignerCanvas'
import DesignerHeader from '../features/designer/components/DesignerHeader'
import PropertyPanel from '../features/designer/components/PropertyPanel'
import WidgetLibrary from '../features/designer/components/WidgetLibrary'
import DesignerLayout from '../layouts/DesignerLayout'
import { screensApi } from '../api/screens.api'
import type { Screen } from '../features/screens/screen.types'

export default function DesignerPage() {
  const { screenId } = useParams<{ screenId: string }>()

  const [screenName, setScreenName] = useState('001 - Overview')
  const [description, setDescription] = useState('Main dashboard for boiler system monitoring and control.')
  const [resolution, setResolution] = useState('1920 x 1080 (Full HD)')
  const [backgroundColor, setBackgroundColor] = useState('#0B1220')
  const [showGrid, setShowGrid] = useState(true)
  const [gridSize, setGridSize] = useState(10)
  const [gridColor, setGridColor] = useState('#1F2937')
  const [snapToGrid, setSnapToGrid] = useState(true)
  const [enableResponsive, setEnableResponsive] = useState(false)

  const [zoom, setZoom] = useState(100)
  const [activeTool, setActiveTool] = useState('pan')

  // Load screen data if screenId is present
  useEffect(() => {
    if (!screenId) return

    screensApi
      .get(screenId)
      .then((screen: Screen) => {
        if (screen) {
          setScreenName(screen.name)
          if (screen.description) setDescription(screen.description)
          if (screen.background) setBackgroundColor(screen.background)
          if (screen.config?.resolutionName) setResolution(screen.config.resolutionName)
        }
      })
      .catch(() => {
        // Keep default Boiler System demo state
      })
  }, [screenId])

  const handleScreenPropertyChange = (key: string, value: string | number | boolean) => {
    switch (key) {
      case 'screenName':
        setScreenName(String(value))
        break
      case 'description':
        setDescription(String(value))
        break
      case 'resolution':
        setResolution(String(value))
        break
      case 'backgroundColor':
        setBackgroundColor(String(value))
        break
      case 'showGrid':
        setShowGrid(Boolean(value))
        break
      case 'gridSize':
        setGridSize(Number(value))
        break
      case 'gridColor':
        setGridColor(String(value))
        break
      case 'snapToGrid':
        setSnapToGrid(Boolean(value))
        break
      case 'enableResponsive':
        setEnableResponsive(Boolean(value))
        break
    }
  }

  return (
    <DesignerLayout
      header={
        <DesignerHeader
          projectName="Boiler System"
          screenName={screenName}
          activeTool={activeTool}
          onToolChange={setActiveTool}
          zoom={zoom}
          onZoomChange={setZoom}
        />
      }
    >
      {/* 1. LEFT TOOLBAR: WIDGET LIBRARY & LAYERS */}
      <WidgetLibrary />

      {/* 2. CENTER: CANVAS WITH RULERS & SCADA DIAGRAM */}
      <DesignerCanvas
        screenName={screenName}
        backgroundColor={backgroundColor}
        showGrid={showGrid}
        gridSize={gridSize}
        gridColor={gridColor}
        zoom={zoom}
        onZoomChange={setZoom}
      />

      {/* 3. RIGHT: PROPERTY PANEL (SCREEN DETAILS INSPECTOR) */}
      <PropertyPanel
        screenName={screenName}
        description={description}
        resolution={resolution}
        backgroundColor={backgroundColor}
        showGrid={showGrid}
        gridSize={gridSize}
        gridColor={gridColor}
        snapToGrid={snapToGrid}
        enableResponsive={enableResponsive}
        onScreenChange={handleScreenPropertyChange}
      />
    </DesignerLayout>
  )
}
