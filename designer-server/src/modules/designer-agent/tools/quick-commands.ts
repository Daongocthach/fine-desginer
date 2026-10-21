import { BadRequestException } from '@nestjs/common';
import { runTool, type AgentToolContext } from './agent-tools';
import { equipmentKindOf } from './equipment-templates';
import type { LintReport } from './screen-lint';
import { normalizeText } from './tag-roles';

/**
 * Slash commands that run the agent tools directly, without a model. They
 * work offline (no AI server at all) and give predictable results.
 */

export type QuickCommandResult =
  { kind: 'answer'; message: string } | { kind: 'proposal'; message: string };

const ARRANGE_WORDS: Record<string, string> = {
  ngang: 'row',
  hang: 'row',
  doc: 'column',
  cot: 'column',
  luoi: 'grid',
  trai: 'align-left',
  phai: 'align-right',
  tren: 'align-top',
  duoi: 'align-bottom',
  giua: 'align-center',
  giuadoc: 'align-middle',
  deungang: 'distribute-horizontal',
  deudoc: 'distribute-vertical',
  thang: 'snap',
};

export const QUICK_COMMAND_HELP = [
  'Lệnh nhanh (chạy ngay, không cần AI):',
  '/kiemtra — chấm điểm màn hình, liệt kê lỗi bố cục/màu/đơn vị/chưa gắn tag',
  '/tagloi — rà soát biến: chưa dùng, trùng tên, trùng địa chỉ, thiếu đơn vị',
  '/timtag <từ khóa> — tìm tag (không dấu cũng được)',
  '/gantag [thiết bị] — tự gắn tag cho widget đang chọn (hoặc cả màn hình)',
  '/thietbi <bơm|động cơ|van|bồn|cảm biến> <tên> — thêm thiết bị (bơm/động cơ/van là SCADA icon) và tự gắn tag',
  '/xep <ngang|doc|luoi|trai|phai|tren|duoi|giua|deungang|deudoc|thang> [khoảng cách] — sắp widget đang chọn',
  '/nhanban <từ> => <sang> — nhân bản widget đang chọn sang thiết bị khác, gắn lại tag (vd P101 => P102)',
  '/doiten <tìm> => <thay> — đổi tên tag hàng loạt',
  '/xoatagthua — đề xuất xóa tag không được dùng ở đâu',
].join('\n');

export function isQuickCommand(prompt: string) {
  return /^\/[\p{L}a-z-]+/iu.test(prompt.trim());
}

function splitArrow(text: string) {
  const parts = text.split(/\s*(?:=>|->|→)\s*/);
  if (parts.length !== 2 || !parts[0].trim())
    throw new BadRequestException('Cú pháp: <tìm> => <thay>');
  return { from: parts[0].trim(), to: parts[1].trim() };
}

function lintText(report: LintReport) {
  if (!report.issues.length)
    return `Điểm màn hình: ${report.score}/100. Không phát hiện vấn đề.`;
  return [
    `Điểm màn hình: ${report.score}/100 (${report.counts.error} lỗi, ${report.counts.warning} cảnh báo, ${report.counts.info} gợi ý).`,
    ...report.issues.slice(0, 25).map((issue) => `• ${issue.message}`),
    ...(report.issues.length > 25
      ? [`… và ${report.issues.length - 25} mục khác.`]
      : []),
  ].join('\n');
}

export async function runQuickCommand(
  prompt: string,
  context: AgentToolContext,
): Promise<QuickCommandResult> {
  const trimmed = prompt.trim();
  const space = trimmed.search(/\s/);
  const name = normalizeText(
    space < 0 ? trimmed.slice(1) : trimmed.slice(1, space),
  ).replace(/\s/g, '');
  const rest = space < 0 ? '' : trimmed.slice(space + 1).trim();

  switch (name) {
    case 'help':
    case 'trogiup':
    case 'lenh':
      return { kind: 'answer', message: QUICK_COMMAND_HELP };

    case 'kiemtra':
    case 'lint': {
      const report = (await runTool('lint_screen', {}, context)) as LintReport;
      return { kind: 'answer', message: lintText(report) };
    }

    case 'tagloi':
    case 'ratag': {
      const issues = (await runTool('find_tag_issues', {}, context)) as {
        totalTags: number;
        unused: { count: number; sample: { name: string }[] };
        duplicateNames: { name: string }[][];
        duplicateAddresses: { name: string; address: string }[][];
        numericWithoutUnit: { count: number; sample: string[] };
        brokenBindings: { widget: string; property: string }[];
      };
      const lines = [`Dự án có ${issues.totalTags} tag.`];
      lines.push(
        `• ${issues.unused.count} tag chưa dùng${
          issues.unused.count
            ? `: ${issues.unused.sample
                .slice(0, 10)
                .map((tag) => tag.name)
                .join(', ')}`
            : ''
        }`,
      );
      for (const group of issues.duplicateNames.slice(0, 5))
        lines.push(`• Trùng tên: ${group.map((tag) => tag.name).join(', ')}`);
      for (const group of issues.duplicateAddresses.slice(0, 5))
        lines.push(
          `• Trùng địa chỉ ${group[0].address}: ${group.map((tag) => tag.name).join(', ')}`,
        );
      if (issues.numericWithoutUnit.count)
        lines.push(
          `• ${issues.numericWithoutUnit.count} tag số thiếu đơn vị: ${issues.numericWithoutUnit.sample.slice(0, 10).join(', ')}`,
        );
      for (const item of issues.brokenBindings.slice(0, 5))
        lines.push(`• Binding hỏng: ${item.widget}.${item.property}`);
      return { kind: 'answer', message: lines.join('\n') };
    }

    case 'timtag':
    case 'tag': {
      const result = (await runTool(
        'search_tags',
        { query: rest, pageSize: 30 },
        context,
      )) as {
        total: number;
        tags: {
          name: string;
          dataType: string;
          unit?: string;
          address?: string;
        }[];
      };
      if (!result.total)
        return { kind: 'answer', message: `Không tìm thấy tag cho "${rest}".` };
      return {
        kind: 'answer',
        message: [
          `${result.total} tag khớp "${rest}":`,
          ...result.tags.map(
            (tag) =>
              `• ${tag.name} — ${tag.dataType}${tag.unit ? `, ${tag.unit}` : ''}${tag.address ? ` (${tag.address})` : ''}`,
          ),
          ...(result.total > result.tags.length
            ? [`… và ${result.total - result.tags.length} tag khác.`]
            : []),
        ].join('\n'),
      };
    }

    case 'gantag': {
      const result = (await runTool(
        'auto_bind',
        rest ? { equipment: rest } : {},
        context,
      )) as {
        bound: {
          widget: string;
          property: string;
          tag: string;
          confidence: number;
        }[];
        missing: { widget: string; property: string; candidates: string[] }[];
      };
      const lines = [
        ...result.bound.map(
          (item) =>
            `✓ ${item.widget}.${item.property} ← ${item.tag} (tin cậy ${Math.round(item.confidence * 100)}%)`,
        ),
        ...result.missing.map(
          (item) =>
            `? ${item.widget}.${item.property}: chưa chắc${item.candidates.length ? ` — gợi ý ${item.candidates.join(', ')}` : ' — không có ứng viên'}`,
        ),
      ];
      if (!result.bound.length)
        return {
          kind: 'answer',
          message: lines.length
            ? lines.join('\n')
            : 'Không có widget thiết bị/giá trị nào chưa gắn tag.',
        };
      return {
        kind: 'proposal',
        message: [`Gắn ${result.bound.length} tag:`, ...lines].join('\n'),
      };
    }

    case 'thietbi':
    case 'tb': {
      const normalized = normalizeText(rest);
      const kind = equipmentKindOf(normalized);
      if (!kind)
        throw new BadRequestException(
          'Cú pháp: /thietbi <bơm|động cơ|van|bồn|cảm biến> <tên>, vd /thietbi bơm P101',
        );
      const label = rest.trim() || kind;
      const result = (await runTool(
        'add_equipment',
        { kind, label },
        context,
      )) as {
        bound: Record<string, string>;
        missing: string[];
      };
      return {
        kind: 'proposal',
        message: [
          `Thêm thẻ "${label}".`,
          ...Object.entries(result.bound).map(
            ([role, tag]) => `✓ ${role} ← ${tag}`,
          ),
          ...(result.missing.length
            ? [`Chưa tìm được tag cho: ${result.missing.join(', ')}`]
            : []),
        ].join('\n'),
      };
    }

    case 'xep': {
      const [word, gap] = rest.split(/\s+/);
      const mode = ARRANGE_WORDS[normalizeText(word ?? '').replace(/\s/g, '')];
      if (!mode)
        throw new BadRequestException(
          `Cú pháp: /xep <${Object.keys(ARRANGE_WORDS).join('|')}> [khoảng cách]`,
        );
      const result = (await runTool(
        'arrange',
        {
          mode,
          ...(gap && Number.isFinite(Number(gap)) ? { gap: Number(gap) } : {}),
        },
        context,
      )) as { arranged: number };
      return {
        kind: 'proposal',
        message: `Sắp xếp ${result.arranged} widget (${mode}).`,
      };
    }

    case 'nhanban': {
      const { from, to } = splitArrow(rest);
      const ids = context.selection;
      if (!ids.length)
        throw new BadRequestException('Hãy chọn widget cần nhân bản trước.');
      const boxes = ids.map((id) => context.draft.widget(id).position ?? {});
      const left = Math.min(...boxes.map((box) => box.x ?? 0));
      const right = Math.max(
        ...boxes.map((box) => (box.x ?? 0) + (box.width ?? 0)),
      );
      const result = (await runTool(
        'clone_and_remap',
        { from, to, dx: right - left + 24 },
        context,
      )) as {
        ids: string[];
        unmatchedBindings: string[];
      };
      return {
        kind: 'proposal',
        message: [
          `Nhân bản ${result.ids.length} widget ${from} → ${to}.`,
          ...(result.unmatchedBindings.length
            ? [
                `Chưa tìm được tag tương ứng cho: ${result.unmatchedBindings.slice(0, 10).join(', ')}`,
              ]
            : []),
        ].join('\n'),
      };
    }

    case 'doiten': {
      const { from, to } = splitArrow(rest);
      const result = (await runTool(
        'rename_tags',
        { find: from, replace: to },
        context,
      )) as {
        count: number;
        sample: { from: string; to: string }[];
        conflicts: string[];
      };
      const lines = [
        ...result.sample
          .slice(0, 15)
          .map((item) => `• ${item.from} → ${item.to}`),
        ...(result.count > 15 ? [`… và ${result.count - 15} tag khác.`] : []),
        ...(result.conflicts.length
          ? [`Bỏ qua vì trùng tên: ${result.conflicts.slice(0, 10).join(', ')}`]
          : []),
      ];
      if (!result.count)
        return {
          kind: 'answer',
          message: [`Không có tag nào chứa "${from}".`, ...lines].join('\n'),
        };
      return {
        kind: 'proposal',
        message: [`Đổi tên ${result.count} tag:`, ...lines].join('\n'),
      };
    }

    case 'xoatagthua': {
      const unused = (await runTool(
        'search_tags',
        { unused: true, pageSize: 50 },
        context,
      )) as {
        total: number;
      };
      if (!unused.total)
        return { kind: 'answer', message: 'Không có tag nào chưa dùng.' };
      const ids: string[] = [];
      for (let page = 1; ids.length < Math.min(unused.total, 500); page += 1) {
        const batch = (await runTool(
          'search_tags',
          { unused: true, pageSize: 50, page },
          context,
        )) as {
          tags: { id: string; pending?: boolean }[];
        };
        if (!batch.tags.length) break;
        ids.push(
          ...batch.tags.filter((tag) => !tag.pending).map((tag) => tag.id),
        );
      }
      const result = (await runTool(
        'delete_tags',
        { ids: ids.slice(0, 500) },
        context,
      )) as {
        deleted: string[];
      };
      return {
        kind: 'proposal',
        message: [
          `Đề xuất xóa ${result.deleted.length} tag chưa dùng (cần duyệt):`,
          result.deleted.slice(0, 20).join(', ') +
            (result.deleted.length > 20 ? ', …' : ''),
        ].join('\n'),
      };
    }

    default:
      return {
        kind: 'answer',
        message: `Không có lệnh "/${name}".\n\n${QUICK_COMMAND_HELP}`,
      };
  }
}
