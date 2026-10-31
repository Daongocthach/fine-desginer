import { BadRequestException } from '@nestjs/common';
import type { ScreenDesignWidgetDto } from '../../screens/dto/save-screen-design.dto';
import type { JointDetection } from '../../hmi/model-joints';
import type { AgentTool } from './agent-tools';
import {
  findPart,
  partAxis,
  widgetParts,
  type FlatPart,
  type PartAxis,
} from './model-part-tools';
import { objectList, optString, reqString, type ToolArgs } from './tool-args';

/** Joints between parts of a project model (see `ModelAssetsService.joints`). */
export type ModelJointsLookup = (
  ref: string,
  parts: string[],
  base?: string,
) => Promise<JointDetection>;

type Vector = [number, number, number];

/** Joint settings of one part in `config.parts`, as the designer's joint inspector writes them. */
interface JointStyle {
  parent?: string | null;
  pivot?: Vector | null;
  axis?: PartAxis | null;
  limits?: [number, number] | null;
}

function vector(raw: unknown, label: string): Vector {
  if (
    Array.isArray(raw) &&
    raw.length === 3 &&
    raw.every((value) => typeof value === 'number' && Number.isFinite(value))
  )
    return raw.map((value: number) => Number(value.toPrecision(6))) as Vector;
  throw new BadRequestException(`${label} phải là [x,y,z] (tọa độ mô hình).`);
}

function limits(raw: unknown, label: string): [number, number] {
  if (
    Array.isArray(raw) &&
    raw.length === 2 &&
    raw.every((value) => typeof value === 'number' && Number.isFinite(value)) &&
    raw[0] <= raw[1]
  )
    return [raw[0], raw[1]];
  throw new BadRequestException(
    `${label} phải là [min,max] độ với min <= max.`,
  );
}

/** Writes a part's joint into `config.parts`; `null` clears a setting, `undefined` keeps it. */
export function writeJointStyle(
  widget: ScreenDesignWidgetDto,
  key: string,
  style: JointStyle,
) {
  const config = (widget.config ??= {}) as Record<string, unknown>;
  const parts = {
    ...((config.parts as Record<string, Record<string, unknown>> | undefined) ??
      {}),
  };
  const next: Record<string, unknown> = { ...parts[key] };
  for (const [name, value] of Object.entries(style)) {
    if (value === undefined) continue;
    if (value === null) delete next[name];
    else next[name] = value;
  }
  if (next.axis === 'y') delete next.axis;
  if (
    typeof next.parent === 'string' &&
    (next.parent === key || next.parent.startsWith(`${key}/`))
  )
    delete next.parent;
  if (Object.keys(next).length) parts[key] = next;
  else delete parts[key];
  config.parts = parts;
}

const label = (part: FlatPart) => `${part.name} (${part.key})`;

export const MODEL_JOINT_TOOLS: AgentTool[] = [
  {
    name: 'detect_model_joints',
    kind: 'propose',
    description:
      'Find and set the joints of a robot or machine in a MODEL_3D widget from the round faces its parts share (bearings, flanges): each found part gets parent (the link it hangs from), pivot and axis (model coordinates, any angle). parts = one assembly part (its children are jointed) or the link parts; base = the part the others hang from (robot base). Call before simulating a robot arm, then simulate one angle per joint. Parts in "unlinked" have no visible joint (hidden by a cover): tell the user to set those with set_part_joints or the designer\'s "axis from round face" pick.',
    args: '{widgetId,parts:[part key|name],base?}',
    async run(args, context) {
      const widget = context.draft.widget(reqString(args, 'widgetId', 200));
      const parts = await widgetParts(context, widget);
      if (!context.modelJoints)
        throw new BadRequestException(
          'Máy chủ này không dò được khớp mô hình.',
        );
      const raw = args.parts;
      if (
        !Array.isArray(raw) ||
        !raw.length ||
        raw.length > 40 ||
        raw.some((item) => typeof item !== 'string')
      )
        throw new BadRequestException(
          '"parts" phải là 1–40 key hoặc tên part.',
        );
      const selected = (raw as string[]).map((ref) => findPart(parts, ref));
      const baseRef = optString(args, 'base', 300);
      const base = baseRef ? findPart(parts, baseRef) : undefined;
      const url = String(widget.config?.modelUrl ?? '');
      const detection = await context.modelJoints(
        url,
        selected.map((part) => part.key),
        base?.key,
      );
      const byKey = new Map(parts.map((part) => [part.key, part]));
      const name = (key: string) =>
        byKey.has(key) ? label(byKey.get(key)!) : key;
      for (const joint of detection.joints)
        writeJointStyle(widget, joint.part, {
          parent: joint.parent,
          pivot: joint.pivot,
          axis: joint.axis,
        });
      return {
        widget: widget.name,
        bases: detection.bases.map(name),
        joints: detection.joints.map((joint) => ({
          part: name(joint.part),
          parent: name(joint.parent),
          pivot: joint.pivot,
          axis: joint.axis,
          radiusMm: Math.round(joint.radius * 1000),
        })),
        unlinked: detection.unlinked.map(name),
      };
    },
  },
  {
    name: 'set_part_joints',
    kind: 'propose',
    description:
      'Set joints of MODEL_3D parts by hand: parent (part it hangs from and follows), pivot [x,y,z] and axis (x|y|z of the parent frame, or a [x,y,z] direction in model coordinates for tilted joints), limits [min,max] degrees for bound angles. null clears a setting. Use detect_model_joints first for robots; this is for joints it could not find or the user corrects.',
    args: '{widgetId,joints:[{part,parent?,pivot?,axis?,limits?}]}',
    async run(args, context) {
      const widget = context.draft.widget(reqString(args, 'widgetId', 200));
      const parts = await widgetParts(context, widget);
      const items = objectList(args, 'joints', 100);
      // Check every item first so nothing is half applied.
      const planned: { part: FlatPart; style: JointStyle }[] = [];
      const errors: string[] = [];
      for (const [index, item] of items.entries()) {
        try {
          planned.push(jointItem(parts, item, `joints[${index}]`));
        } catch (error) {
          if (!(error instanceof BadRequestException)) throw error;
          errors.push(`joints[${index}]: ${error.message}`);
        }
      }
      if (errors.length)
        throw new BadRequestException(
          `${errors.join(' ')} Không đổi khớp nào; sửa rồi gửi lại cả danh sách.`,
        );
      for (const { part, style } of planned)
        writeJointStyle(widget, part.key, style);
      return {
        widget: widget.name,
        updated: planned.map(({ part }) => label(part)),
      };
    },
  },
];

function jointItem(
  parts: FlatPart[],
  item: ToolArgs,
  path: string,
): { part: FlatPart; style: JointStyle } {
  const part = findPart(parts, reqString(item, 'part', 300));
  const style: JointStyle = {};
  if (item.parent === null) style.parent = null;
  else if (item.parent !== undefined) {
    const parent = findPart(parts, reqString(item, 'parent', 300));
    if (parent.key === part.key || parent.key.startsWith(`${part.key}/`))
      throw new BadRequestException(
        `${path}.parent không được là chính part hoặc part con của nó.`,
      );
    style.parent = parent.key;
  }
  if (item.pivot !== undefined)
    style.pivot =
      item.pivot === null ? null : vector(item.pivot, `${path}.pivot`);
  if (item.axis !== undefined)
    style.axis =
      item.axis === null ? null : partAxis(item.axis, `${path}.axis`);
  if (item.limits !== undefined)
    style.limits =
      item.limits === null ? null : limits(item.limits, `${path}.limits`);
  if (!Object.keys(style).length)
    throw new BadRequestException(
      `${path} cần ít nhất một trong parent, pivot, axis, limits.`,
    );
  return { part, style };
}
