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

/** Axis a part turns around (through the part's centre) and travels along, in its parent's frame. */
export type Model3DAxis = 'x' | 'y' | 'z'

/** Per-part override, keyed by the part path (`Model3DPart.key`). */
export interface Model3DPartStyle {
  visible?: boolean
  color?: string
  /** Axis of the bound angle/spin/move (default `y`). */
  axis?: Model3DAxis
  /** Seconds a bound angle or travel takes to reach a new value; 0 or unset jumps to it. */
  motionTime?: number
  /**
   * Joint origin the part turns around, in model coordinates (the loaded
   * file's frame and units); unset turns it around the centre of its bounds.
   */
  pivot?: [number, number, number]
  /**
   * Key of the part this one is jointed to (skeleton link): it follows that
   * part's motion. Unset keeps the file hierarchy (children follow parents).
   */
  parent?: string
}

/** Part properties a tag can drive (binding property `part_<path>_<name>`). */
export type Model3DPartProperty = 'color' | 'visible' | 'angle' | 'spin' | 'move'

/** Tag-driven values of one part; bound values win over the static style. */
export interface Model3DPartValues {
  color?: string
  visible?: boolean
  /** Rotation in degrees. */
  angle?: number
  /** Continuous rotation in degrees per second (motors, fans). */
  spin?: number
  /** Travel along the axis, in % of the model's largest dimension (cylinders, lifts, doors). */
  move?: number
}

/** Part clicked in the 3D view; `point` is the hit in model coordinates (see `Model3DPartStyle.pivot`). */
export interface Model3DPick {
  key: string
  point: [number, number, number]
}

/** Angle and travel the designer previews on the selected joint (not saved). */
export interface Model3DJointTest {
  angle: number
  move: number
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
