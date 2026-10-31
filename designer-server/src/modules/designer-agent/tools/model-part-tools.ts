import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { ScreenDesignWidgetDto } from '../../screens/dto/save-screen-design.dto';
import {
  MODEL_PART_PROPERTIES,
  partBindingProperty,
  parsePartBindingProperty,
  type ModelPart,
  type ModelPartProperty,
} from '../../hmi/model-parts';
import type { AgentTool, AgentToolContext } from './agent-tools';
import { projectTags } from './project-tags';
import { normalizeText } from './tag-roles';
import {
  objectList,
  oneOf,
  optLimit,
  optNumber,
  optString,
  reqString,
  type ToolArgs,
} from './tool-args';

/** Part tree of a project model by its `/uploads/...` URL or asset id; undefined when unknown. */
export type ModelPartsLookup = (
  ref: string,
) => Promise<
  { id: string; name: string; url: string; parts: ModelPart[] } | undefined
>;

export interface FlatPart {
  key: string;
  name: string;
  /** Names from the root, " / " separated. */
  path: string;
  isMesh: boolean;
  childCount: number;
}

const SIMULATION_MODES = ['constant', 'sine', 'sawtooth', 'toggle'] as const;
const PART_AXES = ['x', 'y', 'z'] as const;
/** Axis of the parent's frame, or a unit direction in model coordinates (a tilted joint). */
export type PartAxis = (typeof PART_AXES)[number] | [number, number, number];

/** Joint axis of a tool item: x|y|z, or a non-zero [x,y,z] vector (stored as a unit vector). */
export function partAxis(raw: unknown, label: string): PartAxis {
  if (
    typeof raw === 'string' &&
    (PART_AXES as readonly string[]).includes(raw.toLowerCase())
  )
    return raw.toLowerCase() as PartAxis;
  if (
    Array.isArray(raw) &&
    raw.length === 3 &&
    raw.every((value) => typeof value === 'number' && Number.isFinite(value))
  ) {
    const length = Math.hypot(...(raw as number[]));
    if (length > 1e-9)
      return (raw as number[]).map((value) =>
        Number((value / length).toPrecision(6)),
      ) as PartAxis;
  }
  throw new BadRequestException(
    `"${label}" phải là "x", "y", "z" hoặc vector [x,y,z] khác 0.`,
  );
}
/** Longest part motion time (seconds), as in the designer. */
const MAX_MOTION_TIME = 60;
const RULE_OPERATORS = ['==', '!=', '>', '>=', '<', '<='] as const;

function flatten(parts: ModelPart[], parent = ''): FlatPart[] {
  return parts.flatMap((part) => {
    const path = parent ? `${parent} / ${part.name}` : part.name;
    return [
      {
        key: part.key,
        name: part.name,
        path,
        isMesh: part.isMesh,
        childCount: part.children.length,
      },
      ...flatten(part.children, path),
    ];
  });
}

/** Parts of a MODEL_3D widget's model, cached for the request. */
export async function widgetParts(
  context: AgentToolContext,
  widget: ScreenDesignWidgetDto,
): Promise<FlatPart[]> {
  if (widget.type.toUpperCase() !== 'MODEL_3D')
    throw new BadRequestException(
      `${widget.name} là ${widget.type}, không phải MODEL_3D.`,
    );
  const url =
    typeof widget.config?.modelUrl === 'string'
      ? widget.config.modelUrl.trim()
      : '';
  if (!url)
    throw new BadRequestException(
      `${widget.name} chưa có mô hình; người dùng cần upload model trong designer trước.`,
    );
  if (!context.modelParts)
    throw new BadRequestException(
      'Không đọc được cây part của mô hình ở máy chủ này.',
    );
  const key = `model-parts:${url}`;
  if (!context.cache.has(key))
    context.cache.set(
      key,
      flatten((await context.modelParts(url))?.parts ?? []),
    );
  const parts = context.cache.get(key) as FlatPart[];
  if (!parts.length)
    throw new BadRequestException(
      `Không đọc được part nào trong mô hình của ${widget.name}.`,
    );
  return parts;
}

/** A part by key ("0/2") or by its exact name; several parts with that name is an error. */
export function findPart(parts: FlatPart[], ref: string): FlatPart {
  const byKey = parts.find((part) => part.key === ref.trim());
  if (byKey) return byKey;
  const wanted = normalizeText(ref);
  const named = parts.filter((part) => normalizeText(part.name) === wanted);
  if (named.length === 1) return named[0];
  if (named.length > 1)
    throw new BadRequestException(
      `Có ${named.length} part tên "${ref}": ${named
        .slice(0, 10)
        .map((part) => `${part.key} (${part.path})`)
        .join(', ')}. Dùng key.`,
    );
  const close = parts
    .filter((part) => normalizeText(part.name).includes(wanted))
    .slice(0, 5);
  throw new BadRequestException(
    `Không có part "${ref}".${close.length ? ` Gần giống: ${close.map((part) => `${part.key} ${part.name}`).join(', ')}.` : ''} Gọi inspect_model_parts.`,
  );
}

/**
 * Binding property of a MODEL_3D part: `property` is either a full
 * `part_<key>_<value>` name or one of color/visible/angle/spin/move with `part`.
 */
export async function modelPartBinding(
  context: AgentToolContext,
  widget: ScreenDesignWidgetDto,
  item: ToolArgs,
): Promise<string> {
  const parts = await widgetParts(context, widget);
  const requested = reqString(item, 'property', 100).trim();
  const parsed = parsePartBindingProperty(requested);
  const partRef = parsed?.key ?? optString(item, 'part', 300);
  if (!partRef)
    throw new BadRequestException(
      `MODEL_3D gắn tag theo part: {widgetId, part:<key|tên>, property:${MODEL_PART_PROPERTIES.join('|')}} hoặc property "part_<key>_<giá trị>"; "visible" của cả widget vẫn dùng property "visible".`,
    );
  const value =
    parsed?.property ?? (requested.toLowerCase() as ModelPartProperty);
  if (!MODEL_PART_PROPERTIES.includes(value))
    throw new BadRequestException(
      `Part chỉ gắn được ${MODEL_PART_PROPERTIES.join(', ')}.`,
    );
  const part = findPart(parts, partRef);
  const property = partBindingProperty(part.key, value);
  if (!property)
    throw new BadRequestException(
      `Part ${part.key} nằm quá sâu, không gắn tag được; chọn part cha.`,
    );
  return property;
}

/** `rules`/`defaultResult` of a binding (value mapping, e.g. true → "#16a34a"). */
export function bindingTransform(item: ToolArgs): Record<string, unknown> {
  const raw = item.rules;
  if (raw === undefined || raw === null) return {};
  if (!Array.isArray(raw) || raw.length > 20)
    throw new BadRequestException('"rules" phải là mảng tối đa 20 luật.');
  const rules = raw.map((rule: unknown, index) => {
    const value = rule as ToolArgs;
    if (!value || typeof value !== 'object')
      throw new BadRequestException(`rules[${index}] phải là đối tượng.`);
    const scalar = (key: string) => {
      const v = value[key];
      if (!['string', 'number', 'boolean'].includes(typeof v))
        throw new BadRequestException(
          `rules[${index}].${key} phải là chuỗi, số hoặc true/false.`,
        );
      return v as string | number | boolean;
    };
    return {
      op: oneOf(value, 'op', RULE_OPERATORS, '=='),
      value: scalar('value'),
      result: scalar('result'),
    };
  });
  const fallback = item.defaultResult;
  return {
    rules,
    ...(['string', 'number', 'boolean'].includes(typeof fallback)
      ? { defaultResult: fallback }
      : {}),
  };
}

/** Rules that make a BOOL tag drive a part value the viewer needs as a number or colour. */
function defaultRules(
  property: ModelPartProperty,
  dataType: string,
): Record<string, unknown> {
  if (!dataType.includes('BOOL')) return {};
  if (property === 'color')
    return {
      rules: [{ op: '==', value: true, result: '#16a34a' }],
      defaultResult: '#9ca3af',
    };
  if (property === 'spin')
    return {
      rules: [{ op: '==', value: true, result: 180 }],
      defaultResult: 0,
    };
  if (property === 'angle')
    return { rules: [{ op: '==', value: true, result: 90 }], defaultResult: 0 };
  if (property === 'move')
    return { rules: [{ op: '==', value: true, result: 20 }], defaultResult: 0 };
  return {};
}

const PART_UNITS: Partial<Record<ModelPartProperty, string>> = {
  spin: 'deg/s',
  angle: 'deg',
  move: '%',
  opacity: '%',
};

/** `{axis?, motionTime?}` of a part binding item: the motion axis and easing time of angle/spin/move. */
export function partMotionStyle(item: ToolArgs): {
  axis?: PartAxis;
  motionTime?: number;
} {
  const axis =
    item.axis === undefined ? undefined : partAxis(item.axis, 'axis');
  const motionTime = optNumber(item, 'motionTime', {
    min: 0,
    max: MAX_MOTION_TIME,
  });
  return {
    ...(axis ? { axis } : {}),
    ...(motionTime !== undefined ? { motionTime } : {}),
  };
}

/** Writes a part's motion axis/time into `config.parts`, as the designer's part inspector does. */
export function applyPartMotionStyle(
  widget: ScreenDesignWidgetDto,
  property: string,
  style: ReturnType<typeof partMotionStyle>,
) {
  const parsed = parsePartBindingProperty(property);
  if (!parsed || !Object.keys(style).length) return;
  const config = (widget.config ??= {}) as Record<string, unknown>;
  const parts = {
    ...((config.parts as Record<string, Record<string, unknown>> | undefined) ??
      {}),
  };
  const next: Record<string, unknown> = { ...parts[parsed.key], ...style };
  if (next.axis === 'y') delete next.axis;
  if (!next.motionTime) delete next.motionTime;
  if (Object.keys(next).length) parts[parsed.key] = next;
  else delete parts[parsed.key];
  config.parts = parts;
}

/** `config.simulation` of a SIMULATOR tag (see datasources/tag-simulation.ts). */
export function simulationConfig(
  raw: unknown,
  label: string,
): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new BadRequestException(
      `${label}.simulation phải là {mode,min?,max?,periodMs?,value?}.`,
    );
  const args = raw as ToolArgs;
  const mode = oneOf(args, 'mode', SIMULATION_MODES, 'constant');
  const min = optNumber(args, 'min');
  const max = optNumber(args, 'max');
  const periodMs = optNumber(args, 'periodMs', { min: 100, max: 3_600_000 });
  const value = args.value;
  if (
    value !== undefined &&
    !['string', 'number', 'boolean'].includes(typeof value)
  )
    throw new BadRequestException(
      `${label}.simulation.value phải là chuỗi, số hoặc true/false.`,
    );
  return {
    mode,
    ...(min !== undefined ? { min } : {}),
    ...(max !== undefined ? { max } : {}),
    ...(periodMs !== undefined ? { periodMs } : {}),
    ...(value !== undefined ? { value } : {}),
  };
}

async function simulatorSource(
  context: AgentToolContext,
  requested: string | undefined,
) {
  const sources = await context.prisma.datasource.findMany({
    where: { projectId: context.draft.screen.projectId },
    select: { id: true, name: true, type: true },
  });
  const simulators = sources.filter(
    (source) => source.type.toUpperCase() === 'SIMULATOR',
  );
  if (requested) {
    const found = simulators.find(
      (source) => source.id === requested || source.name === requested,
    );
    if (!found)
      throw new BadRequestException(
        `"${requested}" không phải kết nối SIMULATOR của dự án.`,
      );
    return found;
  }
  if (simulators.length === 1) return simulators[0];
  throw new BadRequestException(
    simulators.length
      ? `Dự án có ${simulators.length} kết nối SIMULATOR (${simulators.map((source) => source.name).join(', ')}); hỏi người dùng dùng kết nối nào rồi gửi datasourceId.`
      : 'Dự án chưa có kết nối SIMULATOR; nhờ người dùng tạo một kết nối loại Simulator trước.',
  );
}

export const MODEL_PART_TOOLS: AgentTool[] = [
  {
    name: 'inspect_model_parts',
    kind: 'read',
    description:
      'Part tree of a MODEL_3D widget (key, name, path, bindable properties). Needed before binding or simulating parts.',
    args: '{widgetId,query?,limit?}',
    async run(args, context) {
      const widget = context.draft.widget(reqString(args, 'widgetId', 200));
      const parts = await widgetParts(context, widget);
      const query = optString(args, 'query', 200);
      const wanted = query ? normalizeText(query) : '';
      const matches = wanted
        ? parts.filter((part) => normalizeText(part.path).includes(wanted))
        : parts;
      const limit = optLimit(args, 'limit', 300) ?? 150;
      const bound = new Set(
        (widget.bindings ?? []).map((binding) => binding.property),
      );
      return {
        widget: widget.name,
        partCount: parts.length,
        parts: matches.slice(0, limit).map((part) => {
          const properties = MODEL_PART_PROPERTIES.map((property) =>
            partBindingProperty(part.key, property),
          );
          return {
            key: part.key,
            name: part.name,
            ...(part.path !== part.name ? { path: part.path } : {}),
            ...(part.isMesh ? { mesh: true } : {}),
            ...(part.childCount ? { children: part.childCount } : {}),
            ...(properties[0] ? {} : { tooDeep: true }),
            ...(properties.some((name) => name && bound.has(name))
              ? {
                  bound: properties.filter((name): name is string =>
                    Boolean(name && bound.has(name)),
                  ),
                }
              : {}),
          };
        }),
        ...(matches.length > limit
          ? { truncated: matches.length - limit }
          : {}),
      };
    },
  },
  {
    name: 'simulate_model_parts',
    kind: 'propose',
    description:
      "Simulate parts of a MODEL_3D widget, including motion: creates one SIMULATOR tag per item and binds it to the part (spin deg/s for motors/fans/rollers, angle deg for arms/valves/doors, move = travel in % of the model's largest dimension for cylinders/lifts/sliding doors/carriages, color, visible, opacity 0-100 % to see through housings, blink = glow on/off for alarms). axis x|y|z (parent frame, default y) or a [x,y,z] model-frame vector is the turn/travel axis (omit it after detect_model_joints, which sets the axis); motionTime (s) eases angle/move to new values. Children follow their parent part (or the parent set by detect_model_joints/set_part_joints), so a robot arm is one item per joint. Only parts the user asked to simulate. simulation.mode constant|sine|sawtooth|toggle (sine/sawtooth for back-and-forth strokes); BOOL tags get default rules (color running green/grey, spin 180 deg/s, angle 90, move 20 %) unless rules are given.",
    args: '{widgetId,datasourceId?,parts:[{part,property,tagName,axis?,motionTime?,dataType?,unit?,simulation:{mode,min?,max?,periodMs?,value?},rules?:[{op,value,result}],defaultResult?}]}',
    async run(args, context) {
      const widget = context.draft.widget(reqString(args, 'widgetId', 200));
      const items = objectList(args, 'parts', 100);
      const source = await simulatorSource(
        context,
        optString(args, 'datasourceId', 200),
      );
      const taken = new Set(
        (await projectTags(context))
          .filter((tag) => tag.datasourceId === source.id)
          .map((tag) => normalizeText(tag.name)),
      );
      // Check every item first so nothing is half applied.
      const planned: {
        property: string;
        name: string;
        dataType: string;
        unit?: string;
        simulation: Record<string, unknown>;
        transform: Record<string, unknown>;
        style: ReturnType<typeof partMotionStyle>;
      }[] = [];
      const errors: string[] = [];
      for (const [index, item] of items.entries()) {
        try {
          const property = await modelPartBinding(context, widget, item);
          const value = parsePartBindingProperty(property)!.property;
          const name = reqString(item, 'tagName', 150).trim();
          if (taken.has(normalizeText(name)))
            throw new BadRequestException(
              `đã có tag "${name}" trong ${source.name}; đặt tên khác hoặc dùng bind_tags.`,
            );
          taken.add(normalizeText(name));
          const fallbackType =
            value === 'visible' || value === 'color' || value === 'blink'
              ? 'BOOL'
              : 'FLOAT';
          const dataType = (optString(item, 'dataType', 50) ?? fallbackType)
            .trim()
            .toUpperCase();
          planned.push({
            property,
            name,
            dataType,
            unit: optString(item, 'unit', 50) ?? PART_UNITS[value],
            simulation: simulationConfig(item.simulation, `parts[${index}]`),
            transform:
              item.rules !== undefined
                ? bindingTransform(item)
                : defaultRules(value, dataType),
            style: partMotionStyle(item),
          });
        } catch (error) {
          if (!(error instanceof BadRequestException)) throw error;
          errors.push(`parts[${index}]: ${error.message}`);
        }
      }
      if (errors.length)
        throw new BadRequestException(
          `${errors.join(' ')} Không tạo mục nào; sửa rồi gửi lại cả danh sách.`,
        );
      const created: { tag: string; property: string }[] = [];
      for (const item of planned) {
        const tagId = randomUUID();
        context.draft.addTagOperation({
          type: 'CREATE_TAG',
          tagId,
          tag: {
            datasourceId: source.id,
            name: item.name,
            address: item.name,
            dataType: item.dataType,
            access: 'READ',
            ...(item.unit ? { unit: item.unit } : {}),
            metadata: { simulation: item.simulation },
          },
        });
        context.draft.bind(
          widget.id!,
          item.property,
          tagId,
          'READ',
          item.transform,
        );
        applyPartMotionStyle(widget, item.property, item.style);
        created.push({ tag: item.name, property: item.property });
      }
      return { datasource: source.name, created };
    },
  },
];
