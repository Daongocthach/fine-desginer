import { BadRequestException } from '@nestjs/common';
import type { ScreenDesignWidgetDto } from '../../screens/dto/save-screen-design.dto';
import type { AgentTool } from './agent-tools';
import {
  findPart,
  partMotionStyle,
  widgetParts,
  type FlatPart,
} from './model-part-tools';
import {
  objectList,
  optBoolean,
  optNumber,
  reqString,
  type ToolArgs,
} from './tool-args';

/** Limits of the designer's sample motion (designer-web model-3d-mock.utils). */
const MAX_MOCK_SPIN = 3600;
const MIN_MOCK_PERIOD = 0.2;
const MAX_MOCK_PERIOD = 600;
const SWING_LIMITS = { angle: 3600, move: 1000 } as const;

interface MockSwing {
  min: number;
  max: number;
  period: number;
}

/** `config.parts[key].mock`: tag-free motion the viewer runs itself. */
interface PartMock {
  spin?: number;
  angle?: MockSwing;
  move?: MockSwing;
  blink?: boolean;
}

function swing(
  item: ToolArgs,
  property: keyof typeof SWING_LIMITS,
): MockSwing | undefined {
  const raw = item[property];
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'object' || Array.isArray(raw))
    throw new BadRequestException(`"${property}" phải là {min,max,period}.`);
  const args = raw as ToolArgs;
  const range = {
    min: -SWING_LIMITS[property],
    max: SWING_LIMITS[property],
  };
  const min = optNumber(args, 'min', range) ?? 0;
  const max = optNumber(args, 'max', range);
  const period = optNumber(args, 'period', {
    min: MIN_MOCK_PERIOD,
    max: MAX_MOCK_PERIOD,
  });
  if (max === undefined || period === undefined)
    throw new BadRequestException(
      `"${property}" cần max và period (giây, ${MIN_MOCK_PERIOD}-${MAX_MOCK_PERIOD}).`,
    );
  if (min === max)
    throw new BadRequestException(`"${property}" cần min khác max.`);
  return { min, max, period };
}

function mockItem(
  parts: FlatPart[],
  item: ToolArgs,
): {
  part: FlatPart;
  mock?: PartMock;
  style: ReturnType<typeof partMotionStyle>;
} {
  const part = findPart(parts, reqString(item, 'part', 300));
  const style = partMotionStyle(item);
  if (optBoolean(item, 'clear')) return { part, style };
  const mock: PartMock = {};
  const spin = optNumber(item, 'spin', {
    min: -MAX_MOCK_SPIN,
    max: MAX_MOCK_SPIN,
  });
  if (spin) mock.spin = spin;
  const angle = swing(item, 'angle');
  if (angle) mock.angle = angle;
  const move = swing(item, 'move');
  if (move) mock.move = move;
  if (optBoolean(item, 'blink')) mock.blink = true;
  if (!Object.keys(mock).length)
    throw new BadRequestException(
      'cần ít nhất một trong spin, angle, move, blink (hoặc clear:true để bỏ).',
    );
  return { part, mock, style };
}

/** Writes (or clears) a part's sample motion and motion axis/time into `config.parts`. */
function writeMock(
  widget: ScreenDesignWidgetDto,
  key: string,
  mock: PartMock | undefined,
  style: ReturnType<typeof partMotionStyle>,
) {
  const config = (widget.config ??= {}) as Record<string, unknown>;
  const parts = {
    ...((config.parts as Record<string, Record<string, unknown>> | undefined) ??
      {}),
  };
  const next: Record<string, unknown> = { ...parts[key], ...style };
  if (mock) next.mock = mock;
  else delete next.mock;
  if (next.axis === 'y') delete next.axis;
  if (!next.motionTime) delete next.motionTime;
  if (Object.keys(next).length) parts[key] = next;
  else delete parts[key];
  config.parts = parts;
}

export const MODEL_MOCK_TOOLS: AgentTool[] = [
  {
    name: 'mock_model_parts',
    kind: 'propose',
    description:
      "Sample (mock) motion of MODEL_3D parts WITHOUT tags, for demos and mock-ups: the viewer runs it itself on the canvas, in preview and at runtime; no tag or datasource is created. spin = deg/s (motors, fans, rollers); angle = {min,max,period} degrees swung back and forth (arms, valves, doors); move = {min,max,period} travel in % of the model's largest dimension (cylinders, lifts, sliding doors); period in seconds for one full back-and-forth; blink = true glows on/off. axis x|y|z or a [x,y,z] model-frame vector and motionTime as in simulate_model_parts (omit axis after detect_model_joints). clear:true removes a part's sample motion. A tag bound to the same property later wins. Only parts the user named.",
    args: '{widgetId,parts:[{part,spin?,angle?:{min?,max,period},move?:{min?,max,period},blink?,axis?,motionTime?,clear?}]}',
    async run(args, context) {
      const widget = context.draft.widget(reqString(args, 'widgetId', 200));
      const parts = await widgetParts(context, widget);
      const items = objectList(args, 'parts', 100);
      // Check every item first so nothing is half applied.
      const planned: ReturnType<typeof mockItem>[] = [];
      const errors: string[] = [];
      for (const [index, item] of items.entries()) {
        try {
          planned.push(mockItem(parts, item));
        } catch (error) {
          if (!(error instanceof BadRequestException)) throw error;
          errors.push(`parts[${index}]: ${error.message}`);
        }
      }
      if (errors.length)
        throw new BadRequestException(
          `${errors.join(' ')} Không đổi mục nào; sửa rồi gửi lại cả danh sách.`,
        );
      for (const { part, mock, style } of planned)
        writeMock(widget, part.key, mock, style);
      return {
        widget: widget.name,
        updated: planned.map(({ part, mock }) => ({
          part: `${part.key} ${part.name}`,
          ...(mock ? { mock } : { cleared: true }),
        })),
      };
    },
  },
];
