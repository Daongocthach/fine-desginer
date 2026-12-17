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

/** Direction in model coordinates (the loaded file's frame), stored as a unit vector. */
export type Model3DVector = [number, number, number]

/** Per-part override, keyed by the part path (`Model3DPart.key`). */
export interface Model3DPartStyle {
  visible?: boolean
  color?: string
  /**
   * Axis of the bound angle/spin/move (default `y`): an axis of the parent's
   * frame, or a direction in model coordinates (a joint axis fitted on a
   * cylindrical face, at any angle).
   */
  axis?: Model3DAxis | Model3DVector
  /** Range the bound angle is clamped to, in degrees (`[min, max]`); spin is not limited. */
  limits?: [number, number]
  /** Opacity in % (100 or unset is opaque); a bound `opacity` wins. */
  opacity?: number
  /** Glow colour while the bound `blink` is on (default red). */
  blinkColor?: string
  /** One glow cycle of the bound `blink`, in milliseconds (default 1000). */
  blinkPeriodMs?: number
  /** Text shown when the pointer rests on the part at runtime. */
  tooltip?: string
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
export type Model3DPartProperty = 'color' | 'visible' | 'angle' | 'spin' | 'move' | 'opacity' | 'blink'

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
  /** Opacity in % (0 invisible, 100 opaque). */
  opacity?: number
  /** Glows on and off (an alarm, a fault). */
  blink?: boolean
}

/** Joint axis fitted on a cylindrical face, in model coordinates. */
export interface Model3DCylinder {
  /** Point of the axis nearest to the click. */
  pivot: Model3DVector
  /** Unit direction of the axis. */
  axis: Model3DVector
  radius: number
}

/**
 * Part clicked in the 3D view; `point` is the hit in model coordinates (see
 * `Model3DPartStyle.pivot`). `cylinder` is the round face under the click
 * when the scene fits cylinders (`null`: the face is not round).
 */
export interface Model3DPick {
  key: string
  point: [number, number, number]
  cylinder?: Model3DCylinder | null
  /** Distance from the camera to the hit (nearer of a part and a scene object wins). */
  distance?: number
}

/** What the next click on the model sets on the selected part's joint. */
export type Model3DPickMode = 'pivot' | 'cylinder'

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

/**
 * Label pinned above a part: a caption and/or a tag value (binding
 * `label_<id>_value`, text colour `label_<id>_color`), facing the camera.
 */
export interface Model3DLabel {
  /** Short identifier used in the binding names (`l1`, `l2`, ...). */
  id: string
  /** Part key the label follows. */
  part: string
  /** Caption before the value; the part name when empty and nothing is bound. */
  text?: string
  unit?: string
  /** Decimals of a numeric value. */
  decimals?: number
  /** Offset from the top of the part, in model units. */
  offset?: Model3DVector
  /** Text colour (a bound colour wins). */
  color?: string
  /** Background colour; `transparent` for none. */
  background?: string
  /** Font size in pixels. */
  fontSize?: number
}

/** Tag-driven values of one label. */
export interface Model3DLabelValues {
  value?: unknown
  color?: string
  /** Status colour: a bar on the label's left edge (`label_<id>_accent`). */
  accent?: string
}

export type Model3DObjectKind = 'box' | 'cylinder' | 'sphere' | 'model' | 'conveyor'

/**
 * Object added to the scene next to the model: a primitive, another uploaded
 * model or a conveyor. Placed in view axes (Y up) from the centre of the model
 * base, in model units. Tags drive it through `obj_<id>_<property>`.
 */
export interface Model3DObject {
  /** Short identifier used in binding names (`o1`, `o2`, ...). */
  id: string
  kind: Model3DObjectKind
  name?: string
  position: Model3DVector
  /** Rotation in degrees around X, Y, Z. */
  rotation: Model3DVector
  /** Size of a primitive (box: width, height, depth; cylinder/sphere: diameter, height); scale of a model. */
  size: Model3DVector
  color?: string
  opacity?: number
  /** `model`: `/uploads/...` URL and format of the uploaded file. */
  url?: string
  format?: Model3DFormat
  /** `conveyor`: items moving along it. */
  conveyor?: Model3DConveyor
  /** `model` made by the component library: the generator kind and params, to regenerate it. */
  equipment?: { kind: string; params: Record<string, Model3DParamValue> }
  /** Parts of a `model` that tags drive (`obj_<id>_<key>`): spin, turn, slide, fill level, lamp. */
  signals?: Model3DSignal[]
  /** Connection points of a `model` (model coordinates), for snapping pipes together. */
  ports?: Model3DPort[]
}

export type Model3DParamValue = number | string | boolean

export type Model3DSignalKind = 'spin' | 'angle' | 'move' | 'level' | 'light'

/** A part of a generated model that a tag drives through `obj_<id>_<key>`. */
export interface Model3DSignal {
  key: string
  /** Node name in the model file. */
  part: string
  kind: Model3DSignalKind
  axis?: 'x' | 'y' | 'z'
  /** angle: degrees; move: metres. */
  limits?: [number, number]
  pivot: Model3DVector
  /** light: lamp colour when on. */
  color?: string
  note: string
}

export interface Model3DPort {
  name: string
  at: Model3DVector
  /** Outward unit direction. */
  dir: Model3DVector
}

/** Parameter of a component library kind. */
export type Model3DParamSpec =
  | { key: string; type: 'number'; def: number; min: number; max: number; help: string }
  | { key: string; type: 'enum'; def: string; values: string[]; help: string }
  | { key: string; type: 'boolean'; def: boolean; help: string }
  | { key: string; type: 'color'; def: string; help: string }

/** One kind of the component library (parametric equipment the server generates). */
export interface Model3DEquipmentKind {
  kind: string
  category: string
  summary: string
  params: Model3DParamSpec[]
}

/** A generated component stored as a project model. */
export interface Model3DGeneratedEquipment {
  kind: string
  params: Record<string, Model3DParamValue>
  name: string
  url: string
  reused: boolean
  size: Model3DVector
  parts: string[]
  signals: Model3DSignal[]
  ports: Model3DPort[]
}

/** Place, turn and size of one object after a gizmo or floor drag. */
export interface Model3DObjectChange {
  id: string
  change: Pick<Model3DObject, 'position' | 'rotation' | 'size'>
}

/** Items a conveyor carries along its length (local X), at `speed` model units per second. */
export interface Model3DConveyor {
  speed: number
  /** Distance between items, model units. */
  spacing: number
  itemShape: 'box' | 'cylinder'
  /** Item size (width, height, depth). */
  itemSize: Model3DVector
  itemColor?: string
  beltColor?: string
}

/** Object properties a tag can drive (binding property `obj_<id>_<name>`). */
export type Model3DObjectProperty = 'color' | 'visible' | 'blink' | 'speed'

/** Tag-driven values of one object; bound values win over its settings. */
export interface Model3DObjectValues {
  color?: string
  visible?: boolean
  blink?: boolean
  speed?: number
  /** Raw values of the object's signals, by signal key. */
  signals?: Record<string, unknown>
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
  /** Runtime: antialiasing, HiDPI resolution and 60 FPS; off draws lighter (`Model3DSceneOptions.lowPower`). */
  runtimeHighQuality: boolean
  wireframe: boolean
  /** CSS colour or `transparent`. */
  background: string
  camera?: Model3DCamera
  parts: Record<string, Model3DPartStyle>
  /** Display names of parts set in the 3D editor (the file's names are often codes), by part key. */
  partNames: Record<string, string>
  labels: Model3DLabel[]
  objects: Model3DObject[]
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

/** Joint found by the server between two parts (`POST .../assets/models/joints`). */
export interface Model3DDetectedJoint {
  part: string
  parent: string
  pivot: Model3DVector
  axis: Model3DVector
  radius: number
  score: number
}

export interface Model3DJointDetection {
  /** Root of each jointed group (the base of a robot). */
  bases: string[]
  joints: Model3DDetectedJoint[]
  /** Parts no joint was found for. */
  unlinked: string[]
}
