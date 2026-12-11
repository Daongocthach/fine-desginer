import { BadRequestException, ConflictException } from '@nestjs/common';
import { parseScriptExports } from '../../../hmi-core';
import type { CodeUsage } from '../../projects/project-code.service';
import { isObject } from '../mcp-access';

export interface ScriptEdit {
  oldText: string;
  newText: string;
}

export function summarizeUsages(usages: readonly CodeUsage[]) {
  let widget = 0;
  let screen = 0;
  let startup = 0;
  for (const usage of usages) {
    if (usage.kind === 'widget') widget += 1;
    else if (usage.kind === 'screen') screen += 1;
    else if (usage.kind === 'startup') startup += 1;
  }
  return { count: usages.length, widget, screen, startup };
}

export function reqString(
  args: Record<string, unknown>,
  key: string,
  maxLength = 150,
): string {
  const value = args[key];
  if (typeof value !== 'string' || !value.trim())
    throw new BadRequestException(`"${key}" không được để trống.`);
  if (value.length > maxLength)
    throw new BadRequestException(
      `"${key}" quá dài (tối đa ${maxLength} ký tự).`,
    );
  return value;
}

export function reqSource(args: Record<string, unknown>): string {
  const value = args.source;
  if (typeof value !== 'string')
    throw new BadRequestException('"source" phải là chuỗi.');
  if (value.length > 100_000)
    throw new BadRequestException('"source" quá dài (tối đa 100000 ký tự).');
  return value;
}

export function reqRevision(args: Record<string, unknown>): number {
  const value = args.revision;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1)
    throw new BadRequestException(
      'Cập nhật script bắt buộc truyền "revision" nguyên dương (đọc lại bằng read_script).',
    );
  return value;
}

export function reqEdits(args: Record<string, unknown>): ScriptEdit[] {
  const raw = args.edits;
  if (!Array.isArray(raw) || raw.length === 0)
    throw new BadRequestException('"edits" phải là mảng không rỗng.');
  return raw.map((item, index) => {
    if (!isObject(item))
      throw new BadRequestException(`Edit #${index + 1} phải là object.`);
    if (typeof item.oldText !== 'string' || item.oldText.length === 0)
      throw new BadRequestException(
        `Edit #${index + 1}: "oldText" phải là chuỗi không rỗng.`,
      );
    if (typeof item.newText !== 'string')
      throw new BadRequestException(
        `Edit #${index + 1}: "newText" phải là chuỗi.`,
      );
    return { oldText: item.oldText, newText: item.newText };
  });
}

export function applyUniqueEdits(
  source: string,
  edits: readonly ScriptEdit[],
  scriptName: string,
): string {
  let next = source;
  for (let i = 0; i < edits.length; i += 1) {
    const { oldText, newText } = edits[i];
    const first = next.indexOf(oldText);
    if (first === -1)
      throw new BadRequestException(
        `Edit #${i + 1}: không tìm thấy oldText trong "${scriptName}". Hãy đọc lại bằng read_script.`,
      );
    let count = 1;
    let pos = first + oldText.length;
    while ((pos = next.indexOf(oldText, pos)) !== -1) {
      count += 1;
      pos += oldText.length;
    }
    if (count > 1)
      throw new BadRequestException(
        `Edit #${i + 1}: oldText xuất hiện ${count} lần trong "${scriptName}" (phải xuất hiện đúng 1 lần); hãy thêm ngữ cảnh xung quanh.`,
      );
    next = next.slice(0, first) + newText + next.slice(first + oldText.length);
  }
  return next;
}

export function rethrowCodeConflict(error: unknown): never {
  if (!(error instanceof ConflictException)) throw error;
  const response = error.getResponse();
  if (typeof response === 'string' && response.includes('another editor'))
    throw new ConflictException(
      'Script đã thay đổi bởi người khác. Hãy đọc lại bằng read_script trước khi lưu.',
    );
  if (isObject(response)) {
    const msg = String(response.message ?? error.message);
    if (msg.includes('another editor'))
      throw new ConflictException(
        'Script đã thay đổi bởi người khác. Hãy đọc lại bằng read_script trước khi lưu.',
      );
    if (response.usages || response.importedBy || response.missing) {
      const details: Record<string, unknown> = {};
      if (response.code) details.code = response.code;
      if (response.missing) details.missing = response.missing;
      if (response.usages) details.usages = response.usages;
      if (response.importedBy) details.importedBy = response.importedBy;
      throw new ConflictException(
        `${conflictHint(response.code, msg)}\n${JSON.stringify(details, null, 2)}`,
      );
    }
  }
  throw error;
}

/** Vietnamese guidance for the project-code conflicts an agent can resolve. */
function conflictHint(code: unknown, fallback: string): string {
  switch (code) {
    case 'SCRIPT_IN_USE':
      return 'Script đang được widget, sự kiện màn hình, startup script hoặc script khác dùng (xem usages/importedBy). Gỡ các chỗ dùng trước, hoặc gọi lại với force: true để vẫn xóa (startup script bị gỡ; action RUN_SCRIPT và import trỏ tới script này sẽ hỏng).';
    case 'SCRIPT_FUNCTION_IN_USE':
      return 'Bản sửa xóa hàm đang được dùng (xem missing/usages). Giữ lại các hàm đó, hoặc gọi lại với force: true để vẫn lưu.';
    case 'SCRIPT_IMPORTED':
      return 'Script khác đang import script này nên không đổi tên được (xem importedBy). Sửa import trước, hoặc gọi lại với force: true.';
    default:
      return fallback;
  }
}

export function exportedFunctionNames(kind: string, source: string): string[] {
  return kind === 'SCRIPT'
    ? parseScriptExports(source).functions.map((fn) => fn.name)
    : [];
}
