import { BadRequestException } from '@nestjs/common';
import {
  CUSTOM_SHAPES,
  EQUIPMENT_KINDS,
  generateEquipment,
  type GeneratedEquipment,
} from '../../hmi/equipment';
import type { ParamSpec } from '../../hmi/equipment/equipment-types';
import { modelPartTree, type ModelPart } from '../../hmi/model-parts';
import type { ScreenDesignWidgetDto } from '../../screens/dto/save-screen-design.dto';
import type { AgentTool } from './agent-tool.types';
import { writeJointStyle } from './model-joint-tools';
import { optRecord, optString, reqString } from './tool-args';

/** Stores a generated GLB as a project model (see `ModelAssetsService.storeGenerated`). */
export type ModelGenerator = (
  name: string,
  glb: Uint8Array,
) => Promise<{ name: string; url: string; reused: boolean }>;

/** `key=default`, `key=a|b`, `key?` (boolean), `color`: compact enough for the tool list. */
function signature(spec: ParamSpec) {
  if (spec.type === 'number') return `${spec.key}=${spec.def}`;
  if (spec.type === 'enum') return `${spec.key}=${spec.values.join('|')}`;
  if (spec.type === 'boolean') return `${spec.key}?`;
  return spec.key;
}

const KINDS_HELP = EQUIPMENT_KINDS.map(
  (kind) =>
    `${kind.kind}{${kind.params.map(signature).join(',')}}: ${kind.summary}`,
).join(' | ');

/** Part keys by name: the viewer's child-index paths of the generated tree. */
function keysByName(parts: ModelPart[], out = new Map<string, string>()) {
  for (const part of parts) {
    out.set(part.name, part.key);
    keysByName(part.children, out);
  }
  return out;
}

/** Points a MODEL_3D widget at the new model; part settings of another model are dropped. */
function attach(
  widget: ScreenDesignWidgetDto,
  model: { name: string; url: string },
  generated: GeneratedEquipment,
  keys: Map<string, string>,
) {
  if (widget.type.toUpperCase() !== 'MODEL_3D')
    throw new BadRequestException(
      `${widget.name} là ${widget.type}, không phải MODEL_3D.`,
    );
  const config = (widget.config ??= {}) as Record<string, unknown>;
  let dropped = 0;
  if (config.modelUrl !== model.url) {
    delete config.parts;
    if (Array.isArray(config.labels))
      config.labels = config.labels.filter(
        (label: { part?: unknown }) =>
          typeof label?.part === 'string' && label.part.startsWith('obj:'),
      );
    const bindings = widget.bindings ?? [];
    widget.bindings = bindings.filter(
      (binding) => !String(binding.property ?? '').startsWith('part_'),
    );
    dropped = bindings.length - widget.bindings.length;
  }
  Object.assign(config, {
    modelUrl: model.url,
    modelFormat: 'glb',
    modelName: model.name,
    upAxis: 'Y',
    modelRotation: [0, 0, 0],
  });
  for (const motion of generated.motions) {
    const key = keys.get(motion.part);
    if (!key) continue;
    writeJointStyle(widget, key, {
      pivot: motion.pivot,
      axis: motion.axis,
      ...(motion.motion === 'angle' && motion.limits
        ? { limits: motion.limits }
        : {}),
    });
  }
  return dropped;
}

export const MODEL_GENERATE_TOOLS: AgentTool[] = [
  {
    name: 'generate_equipment_model',
    kind: 'propose',
    description: `Generates a 3D model of a piece of equipment from a few sizes (metres, Y up, front +Z) and saves it as a project model (same name + same sizes reuses it). Use it when the user wants a 3D tank/pump/robot… and the project has no model for it; prefer an uploaded model the user names. Parts are named and moving parts come with their joint (pivot, axis, limits), so simulate_model_parts / bind_tags work right away with the part names returned. widgetId = a MODEL_3D widget to show it in (its joints are set; part settings of a previous model are dropped); without widgetId, pass the returned "model" name as a type model of layout_model_scene (unit "m"). Kinds: ${KINDS_HELP} | custom{parts}: anything else, put together from primitives: parts:[{name (A-z0-9_), shape ${CUSTOM_SHAPES.join('|')}, size (box [w,h,d]; cylinder [diameter,height] along Y; cone [bottomD,height,topD]; tube [outerD,height,innerD]; sphere [d]; dome [d,height]; torus [d,thickness]), at [x,y,z] = part origin and pivot in the parent's frame, offset [x,y,z] = shape centre from the origin (e.g. a door: at = hinge, offset = [w/2,0,0]), rotate [x,y,z] degrees, color, parent (name; children follow it), motion spin|angle|move, axis x|y|z, limits [min,max] (degrees, or metres for move)}].`,
    args: '{kind,name?,params?:{...},parts?:[...] (custom),widgetId?}',
    async run(args, context) {
      if (!context.generateModel)
        throw new BadRequestException('Máy chủ này không lưu được model 3D.');
      const kind = reqString(args, 'kind', 40).trim();
      const name = optString(args, 'name', 120)?.trim();
      const params = optRecord(args, 'params') ?? {};
      const generated = generateEquipment(
        kind,
        params,
        args.parts,
        (name ?? kind).replace(/[^A-Za-z0-9_]/g, '_'),
      );
      const modelName =
        name ||
        `${kind} ${generated.size.map((side) => Number(side.toFixed(2))).join('x')}m`;
      const stored = await context.generateModel(modelName, generated.glb);
      const keys = keysByName(modelPartTree('glb', generated.glb, stored.name));
      const widgetId = optString(args, 'widgetId', 200);
      const widget = widgetId ? context.draft.widget(widgetId) : undefined;
      const dropped = widget ? attach(widget, stored, generated, keys) : 0;
      return {
        model: stored.name,
        url: stored.url,
        reused: stored.reused,
        sizeMetres: generated.size,
        ...(Object.keys(generated.params).length
          ? { params: generated.params }
          : {}),
        parts: generated.parts.map((part) => ({
          name: part,
          key: keys.get(part),
        })),
        motions: generated.motions.map((motion) => ({
          part: motion.part,
          motion: motion.motion,
          axis: motion.axis,
          ...(motion.motion === 'angle' && motion.limits
            ? { limits: motion.limits }
            : {}),
          ...(motion.percentRange ? { movePercent: motion.percentRange } : {}),
          note: motion.note,
        })),
        ...(generated.signals.length
          ? {
              signals: generated.signals.map(
                (signal) => `${signal.key}: ${signal.kind} ${signal.part}`,
              ),
            }
          : {}),
        ...(generated.ports.length
          ? { ports: generated.ports.map((port) => port.name) }
          : {}),
        ...(widget
          ? {
              widget: widget.name,
              ...(dropped
                ? { warning: `Đã bỏ ${dropped} binding part của model cũ.` }
                : {}),
            }
          : {
              next: 'layout_model_scene types[].model = this "model" with unit "m", or set it on a MODEL_3D widget via widgetId',
            }),
      };
    },
  },
];
