/** File format the viewer loads (STEP/IGES/BREP are converted to GLB by the server). */
export type Model3DFormat = 'glb' | 'stl' | 'obj'

/** Axis that points up in the model file: glTF is Y-up, most STL/OBJ exports from CAD are Z-up. */
export type Model3DUpAxis = 'X' | 'Y' | 'Z'

/** Triangulation detail of a STEP/IGES/BREP upload. */
export type Model3DQuality = 'low' | 'medium' | 'high'

export type Model3DView = 'front' | 'back' | 'left' | 'right' | 'top' | 'iso'

/** Saved camera, in model units after centring the model on the grid. */
export interface Model3DCamera {
  position: [number, number, number]
  target: [number, number, number]
}

/** Axis a part turns around (in its parent's frame, through the part's centre). */
export type Model3DAxis = 'x' | 'y' | 'z'

/** Per-part override, keyed by the part path (`Model3DPart.key`). */
export interface Model3DPartStyle {
  visible?: boolean
  color?: string
  /** Rotation axis of the bound angle/spin (default `y`). */
  axis?: Model3DAxis
}

/** Part properties a tag can drive (binding property `part_<path>_<name>`). */
export type Model3DPartProperty = 'color' | 'visible' | 'angle' | 'spin'

/** Tag-driven values of one part; bound values win over the static style. */
export interface Model3DPartValues {
  color?: string
  visible?: boolean
  /** Rotation in degrees. */
  angle?: number
  /** Continuous rotation in degrees per second (motors, fans). */
  spin?: number
}

/** Node of the model tree. `key` is the child index path from the model root ("0/2/1"). */
export interface Model3DPart {
  key: string
  name: string
  /** True for nodes that draw geometry. */
  isMesh: boolean
  children: Model3DPart[]
}

/** MODEL_3D widget config, normalised (see `model3DSettings`). */
export interface Model3DSettings {
  /** `/uploads/...` URL of the model file; empty for an empty viewer. */
  modelUrl: string
  modelName: string
  modelFormat: Model3DFormat
  upAxis: Model3DUpAxis
  /** Additional model rotation in degrees, after correcting its up axis. */
  modelRotation: [number, number, number]
  /** Ground translation, as percentages of the model's largest dimension. */
  gridOffset: [number, number, number]
  showGrid: boolean
  /** Runtime: the operator can rotate/zoom/pan. */
  allowOrbit: boolean
  autoRotate: boolean
  wireframe: boolean
  /** CSS colour or `transparent`. */
  background: string
  camera?: Model3DCamera
  parts: Record<string, Model3DPartStyle>
}

/** Response of `POST /projects/:id/assets/models`. */
export interface ModelAsset {
  id: string
  ref: string
  name: string
  kind: 'MODEL3D'
  url: string
  mimeType: string
  size: number
  /** The upload was a CAD file converted to GLB. */
  converted: boolean
  createdAt: string
}
