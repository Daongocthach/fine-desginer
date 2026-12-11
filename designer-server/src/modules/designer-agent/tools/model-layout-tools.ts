import { BadRequestException } from '@nestjs/common';
import {
  equipmentKind,
  generateEquipment,
  type EquipmentPort,
  type GeneratedSignal,
} from '../../hmi/equipment';
import type { Params } from '../../hmi/equipment/equipment-types';
import type { ModelBounds } from '../../hmi/model-geometry';
import type { AgentTool, AgentToolContext } from './agent-tool.types';
import {
  boxSize,
  footprintBounds,
  placeModel,
  round,
  uprightBox,
  type UpAxis,
  type Vec3,
} from './model-layout';
import {
  objectList,
  oneOf,
  optBoolean,
  optNumber,
  optString,
  reqString,
  type ToolArgs,
} from './tool-args';

/** Project 3D models the layout tool places, by file name, URL or asset id. */
export interface ModelLibrary {
  describe(ref: string): Promise<
    | {
        name: string;
        url: string;
        format: 'glb' | 'stl' | 'obj';
        bounds?: ModelBounds;
      }
    | undefined
  >;
  names(): Promise<string[]>;
  /** Generator settings when the model (by URL) is a generated equipment model. */
  equipment?(
    url: string,
  ): Promise<{ kind: string; params: Record<string, unknown> } | undefined>;
}

/** What a generated equipment model brings to its scene objects (see the web's `Model3DObject`). */
interface EquipmentInfo {
  equipment: { kind: string; params: Params };
  signals: GeneratedSignal[];
  ports: EquipmentPort[];
}

/** Signals and ports of a stored generated model, built again from its settings. */
async function equipmentInfo(
  library: ModelLibrary,
  url: string,
): Promise<EquipmentInfo | undefined> {
  const tag = await library.equipment?.(url);
  if (!tag || !equipmentKind(tag.kind)) return undefined;
  try {
    const model = generateEquipment(tag.kind, tag.params);
    return {
      equipment: { kind: model.kind, params: model.params },
      signals: model.signals,
      ports: model.ports,
    };
  } catch (error) {
    // Settings of an older generator: place it as a plain model.
    if (error instanceof BadRequestException) return undefined;
    throw error;
  }
}

/** Objects the tool writes carry this id prefix, so a new layout replaces the last one. */
const ID_PREFIX = 'ly';
const FLOOR_ID = 'lyfloor';
/** `MAX_OBJECTS` of the viewer (designer-web model-3d-objects.utils). */
const MAX_OBJECTS = 200;
/** `MAX_LABELS` of the viewer (designer-web model-3d-labels.utils). */
const MAX_LABELS = 100;
const MAX_METRES = 1000;
const UNIT_SCALE = { m: 1, cm: 0.01, mm: 0.001 } as const;
/** A model this large in file units is taken to be in millimetres. */
const MILLIMETRE_GUESS = 20;
const PALETTE = [
  '#93c5fd',
  '#86efac',
  '#fde68a',
  '#cbd5e1',
  '#fca5a5',
  '#c4b5fd',
];
const SHAPES = ['box', 'cylinder', 'conveyor'] as const;

type Shape = (typeof SHAPES)[number];

interface TypeSpec {
  type: string;
  shape: Shape;
  footprint: [number, number];
  height: number;
  color: string;
  yaw: number;
  /** Name labels over machines of this type (conveyors: off by default). */
  label: boolean;
  model?: {
    name: string;
    url: string;
    format: 'glb' | 'stl' | 'obj';
    bounds?: ModelBounds;
    up: UpAxis;
    scale: number;
    equipment?: EquipmentInfo;
  };
}

function footprint(item: ToolArgs, fallback: [number, number]) {
  const value = item.footprint;
  if (value === undefined || value === null) return undefined;
  if (
    !Array.isArray(value) ||
    value.length !== 2 ||
    value.some(
      (side) => typeof side !== 'number' || !(side > 0) || side > MAX_METRES,
    )
  )
    throw new BadRequestException(
      `"footprint" là [rộng, sâu] mét, ví dụ [${fallback.join(', ')}].`,
    );
  return value as [number, number];
}

/** Uniform scale of a model: its unit, else fitted to the footprint or height, else guessed. */
function modelScale(item: ToolArgs, size: Vec3 | undefined) {
  const unit = optString(item, 'unit', 10);
  if (unit !== undefined)
    return UNIT_SCALE[oneOf(item, 'unit', ['m', 'cm', 'mm'])];
  if (!size || !size.every((side) => side > 0)) return 1;
  const fit = footprint(item, [2, 2]);
  if (fit) return Math.min(fit[0] / size[0], fit[1] / size[2]);
  const height = optNumber(item, 'height', { min: 0.01, max: MAX_METRES });
  if (height) return height / size[1];
  return Math.max(...size) >= MILLIMETRE_GUESS ? UNIT_SCALE.mm : 1;
}

async function readType(
  item: ToolArgs,
  index: number,
  library: ModelLibrary | undefined,
): Promise<TypeSpec> {
  const type = reqString(item, 'type', 60).trim();
  const shape = oneOf(item, 'shape', SHAPES, 'box');
  const fallback: [number, number] =
    shape === 'conveyor' ? [3, 0.6] : [1.5, 1.5];
  const spec: TypeSpec = {
    type,
    shape,
    footprint: footprint(item, fallback) ?? fallback,
    height:
      optNumber(item, 'height', { min: 0.01, max: MAX_METRES }) ??
      (shape === 'conveyor' ? 0.8 : 2),
    color: optString(item, 'color', 40) ?? PALETTE[index % PALETTE.length],
    yaw: optNumber(item, 'yaw', { min: -360, max: 360 }) ?? 0,
    label: optBoolean(item, 'label') ?? shape !== 'conveyor',
  };
  const ref = optString(item, 'model', 300)?.trim();
  if (!ref) return spec;
  if (!library)
    throw new BadRequestException('Máy chủ này không đọc được model 3D.');
  const model = await library.describe(ref);
  if (!model) {
    const names = await library.names();
    throw new BadRequestException(
      `Không có model "${ref}" trong dự án. ${names.length ? `Có: ${names.join(', ')}.` : 'Dự án chưa upload model nào; dùng khối (bỏ "model").'}`,
    );
  }
  const up = oneOf(
    item,
    'upAxis',
    ['X', 'Y', 'Z'],
    model.format === 'stl' ? 'Z' : 'Y',
  );
  const size = model.bounds && boxSize(uprightBox(model.bounds, up));
  spec.model = {
    ...model,
    up,
    scale: modelScale(item, size),
    equipment: await equipmentInfo(library, model.url),
  };
  if (size)
    spec.footprint = [size[0] * spec.model.scale, size[2] * spec.model.scale];
  return spec;
}

interface Placed {
  name: string;
  spec: TypeSpec;
  x: number;
  z: number;
  yaw: number;
  label: boolean;
}

function readItem(
  item: ToolArgs,
  types: Map<string, TypeSpec>,
  metres: number,
): Placed {
  const type = reqString(item, 'type', 60).trim();
  const spec = types.get(type.toLowerCase());
  if (!spec)
    throw new BadRequestException(
      `type "${type}" chưa khai báo trong "types" (${[...types.values()].map((t) => t.type).join(', ')}).`,
    );
  const coordinate = (key: 'x' | 'z') => {
    const value = optNumber(item, key);
    if (value === undefined) throw new BadRequestException(`Thiếu "${key}".`);
    return value * metres;
  };
  return {
    name: reqString(item, 'name', 100).trim(),
    spec,
    x: coordinate('x'),
    z: coordinate('z'),
    yaw: spec.yaw + (optNumber(item, 'rotation', { min: -360, max: 360 }) ?? 0),
    label: optBoolean(item, 'label') ?? spec.label,
  };
}

/** Scene object of one placed item, `x`/`z` already moved to the layout centre. */
function sceneObject(id: string, item: Placed): Record<string, unknown> {
  const { spec } = item;
  const object: Record<string, unknown> = { id, name: item.name };
  const yawRotation: Vec3 = [0, round(item.yaw), 0];
  const [width, depth] = spec.footprint;
  if (spec.model) {
    const { model } = spec;
    const box = model.bounds ?? { min: [0, 0, 0], max: [0, 0, 0] };
    return {
      ...object,
      kind: 'model',
      url: model.url,
      format: model.format,
      size: [model.scale, model.scale, model.scale],
      ...placeModel(box, model.up, model.scale, item),
      // Tags drive each signal through `obj_<id>_<signal.key>`.
      ...(model.equipment ?? {}),
    };
  }
  if (spec.shape === 'conveyor')
    return {
      ...object,
      kind: 'conveyor',
      color: spec.color,
      position: [round(item.x), 0, round(item.z)],
      rotation: yawRotation,
      size: [width, spec.height, depth],
      conveyor: {
        speed: 0.3,
        spacing: round(Math.max(depth * 1.2, 0.3)),
        itemShape: 'box',
        itemSize: Array(3).fill(round(depth * 0.4)),
      },
    };
  return {
    ...object,
    kind: spec.shape,
    color: spec.color,
    position: [round(item.x), round(spec.height / 2), round(item.z)],
    rotation: yawRotation,
    size:
      spec.shape === 'cylinder'
        ? [width, spec.height, width]
        : [width, spec.height, depth],
  };
}

function writeLayout(
  context: AgentToolContext,
  widgetId: string,
  items: Placed[],
  floor: boolean,
) {
  const widget = context.draft.widget(widgetId);
  if (widget.type.toUpperCase() !== 'MODEL_3D')
    throw new BadRequestException(
      `${widget.name} là ${widget.type}, không phải MODEL_3D.`,
    );
  const config = (widget.config ??= {}) as Record<string, unknown>;
  const kept = (Array.isArray(config.objects) ? config.objects : []).filter(
    (object: { id?: unknown }) =>
      typeof object?.id !== 'string' || !object.id.startsWith(ID_PREFIX),
  );
  if (kept.length + items.length + (floor ? 1 : 0) > MAX_OBJECTS)
    throw new BadRequestException(
      `Widget giữ tối đa ${MAX_OBJECTS} vật (đang có ${kept.length} vật khác).`,
    );
  const rects = items.map((item) =>
    footprintBounds(item.x, item.z, ...item.spec.footprint, item.yaw),
  );
  const minX = Math.min(...rects.map((rect) => rect.minX));
  const maxX = Math.max(...rects.map((rect) => rect.maxX));
  const minZ = Math.min(...rects.map((rect) => rect.minZ));
  const maxZ = Math.max(...rects.map((rect) => rect.maxZ));
  // Centre the layout on the viewer's origin (the model base centre).
  const [centreX, centreZ] = [(minX + maxX) / 2, (minZ + maxZ) / 2];
  const objects = items.map((item, index) =>
    sceneObject(`${ID_PREFIX}${index + 1}`, {
      ...item,
      x: item.x - centreX,
      z: item.z - centreZ,
    }),
  );
  const size = [round(maxX - minX + 2), round(maxZ - minZ + 2)];
  if (floor)
    objects.unshift({
      id: FLOOR_ID,
      name: 'Floor',
      kind: 'box',
      color: '#e5e7eb',
      position: [0, -0.025, 0],
      rotation: [0, 0, 0],
      size: [size[0], 0.05, size[1]],
    });
  config.objects = [...kept, ...objects];
  return { widget, size, labelled: writeLabels(config, items) };
}

/**
 * Name labels pinned over the placed objects (`part: "obj:<id>"`, no caption:
 * the viewer shows the object name), replacing the previous layout's labels.
 * Returns how many were left out over the viewer's label limit.
 */
function writeLabels(config: Record<string, unknown>, items: Placed[]) {
  const kept = (Array.isArray(config.labels) ? config.labels : []).filter(
    (label: { id?: unknown }) =>
      typeof label?.id !== 'string' || !label.id.startsWith(ID_PREFIX),
  );
  const wanted = items.flatMap((item, index) =>
    item.label
      ? [
          {
            id: `${ID_PREFIX}${index + 1}`,
            part: `obj:${ID_PREFIX}${index + 1}`,
          },
        ]
      : [],
  );
  const room = Math.max(MAX_LABELS - kept.length, 0);
  config.labels = [...kept, ...wanted.slice(0, room)];
  return {
    count: Math.min(wanted.length, room),
    skipped: Math.max(wanted.length - room, 0),
  };
}

export const MODEL_LAYOUT_TOOLS: AgentTool[] = [
  {
    name: 'layout_model_scene',
    kind: 'propose',
    description:
      'Builds a 3D plant/line layout in a MODEL_3D widget from a floor plan (usually an attached layout image): one scene object per machine. Declare each machine TYPE once (types): model = project 3D model file name to copy for that type (scaled from its unit m|cm|mm, else fitted to footprint [width,depth] m, else height; upAxis Y for GLB, Z for most CAD exports); without model the type is a coloured box (shape box|cylinder|conveyor, footprint, height, color — use the legend colours of the image). Then list EVERY machine of the plan (items) with its label (e.g. "CNC56 OP2"), type and centre x (right) and z (down the image), in metres, or in image pixels with metersPerUnit (estimate it from a known size, e.g. a 2 m machine box). rotation = extra yaw in degrees. Each machine gets a name label above it (label:false on a type or item to skip; conveyors have none unless label:true). The layout is centred on the viewer and laid on a floor (floor:false to skip); running it again replaces the previous layout, objects added by hand stay. Read the image carefully: count machines per cell, keep relative positions. Objects of generated equipment models carry their signals (tag binding property obj_<objectId>_<signal key>: motions, level, lamps) and pipe ports.',
    args: '{widgetId,types:[{type,model?,unit?,footprint?:[w,d],height?,upAxis?,yaw?,shape?,color?,label?}],items:[{name,type,x,z,rotation?,label?}],metersPerUnit?,floor?}',
    async run(args, context) {
      const widgetId = reqString(args, 'widgetId', 200);
      const typeArgs = objectList(args, 'types', 30);
      const metres =
        optNumber(args, 'metersPerUnit', { min: 1e-6, max: 100 }) ?? 1;
      const types = new Map<string, TypeSpec>();
      for (const [index, item] of typeArgs.entries()) {
        let spec: TypeSpec;
        try {
          spec = await readType(item, index, context.modelLibrary);
        } catch (error) {
          if (!(error instanceof BadRequestException)) throw error;
          throw new BadRequestException(`types[${index}]: ${error.message}`);
        }
        types.set(spec.type.toLowerCase(), spec);
      }
      const errors: string[] = [];
      const items: Placed[] = [];
      for (const [index, item] of objectList(
        args,
        'items',
        MAX_OBJECTS - 1,
      ).entries()) {
        try {
          items.push(readItem(item, types, metres));
        } catch (error) {
          if (!(error instanceof BadRequestException)) throw error;
          errors.push(`items[${index}]: ${error.message}`);
        }
      }
      if (errors.length)
        throw new BadRequestException(
          `${errors.join(' ')} Không đổi gì; sửa rồi gửi lại cả danh sách.`,
        );
      if (!items.length) throw new BadRequestException('"items" đang rỗng.');
      const { widget, size, labelled } = writeLayout(
        context,
        widgetId,
        items,
        optBoolean(args, 'floor') ?? true,
      );
      return {
        widget: widget.name,
        placed: items.length,
        sizeMetres: size,
        labels: labelled.count,
        ...(labelled.skipped
          ? {
              warning: `${labelled.skipped} máy không có nhãn: widget hiện tối đa ${MAX_LABELS} nhãn.`,
            }
          : {}),
        types: [...types.values()].map((spec) => ({
          type: spec.type,
          count: items.filter((item) => item.spec === spec).length,
          ...(spec.model
            ? {
                model: spec.model.name,
                scale: Number(spec.model.scale.toPrecision(4)),
                ...(spec.model.equipment
                  ? {
                      signals: spec.model.equipment.signals.map(
                        (signal) => `${signal.key} (${signal.kind})`,
                      ),
                    }
                  : {}),
                footprintMetres: spec.footprint.map((side) => round(side, 2)),
                ...(spec.model.bounds
                  ? {}
                  : {
                      warning: 'không đọc được kích thước model; dùng tỷ lệ 1',
                    }),
              }
            : { shape: spec.shape }),
        })),
      };
    },
  },
];
