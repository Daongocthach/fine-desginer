/** A screen (SCADA view) that belongs to one factory, shown under it in the sidebar. */
export interface ScadaScreenItem {
  id: string
  name: string
}

/** A factory group in the sidebar tree. */
export interface ScadaFactoryItem {
  id: string
  name: string
  screens: ScadaScreenItem[]
}
