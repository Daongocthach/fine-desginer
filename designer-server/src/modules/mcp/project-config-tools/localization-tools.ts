import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  GLOSSARY_MAX_TERMS,
  GLOSSARY_TEXT_MAX_LENGTH,
} from '../../../common/localization/widget-localization';
import {
  PutGlossaryDto,
  PutProjectLanguagesDto,
  TranslateGlossaryDto,
} from '../../projects/dto/project-localization.dto';
import { LANGUAGE_IN_USE } from '../../projects/project-language-removal';
import type { ConfigTool, ConfigToolDeps } from './config-tool.types';
import { PROJECT_ID_SCHEMA, omitKeys, validateDto } from './config-tool.utils';

/**
 * The stored glossary, without texts of languages the project no longer has:
 * writing those back would be refused.
 */
async function currentGlossary(deps: ConfigToolDeps, projectId: string) {
  const [terms, languages] = await Promise.all([
    deps.localization.getGlossary(projectId),
    deps.localization.getLanguages(projectId),
  ]);
  const locales = new Set(languages.map((language) => language.locale));
  return terms.map((term) => ({
    key: term.key,
    texts: Object.fromEntries(
      Object.entries(term.texts).filter(([locale]) => locales.has(locale)),
    ),
  }));
}

export const LOCALIZATION_TOOLS: ConfigTool[] = [
  {
    name: 'get_languages',
    scope: 'read',
    description:
      'Liệt kê các ngôn ngữ đã cấu hình của dự án (locale, displayName, isDefault).',
    inputSchema: {
      type: 'object',
      properties: { projectId: PROJECT_ID_SCHEMA },
      required: ['projectId'],
      additionalProperties: false,
    },
    async run(ctx, _args, deps) {
      return deps.localization.getLanguages(ctx.projectId);
    },
  },
  {
    name: 'set_languages',
    scope: 'write',
    description:
      'Đặt danh sách ngôn ngữ của dự án (thay thế toàn bộ). Phải có ít nhất 1 ngôn ngữ, các locale không trùng nhau và có đúng 1 ngôn ngữ mặc định (isDefault: true). Ngôn ngữ không có trong danh sách bị xóa cùng bản dịch widget và text glossary của nó; bị từ chối nếu action SET_LANGUAGE còn chuyển sang ngôn ngữ đó.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        languages: {
          type: 'array',
          minItems: 1,
          maxItems: 50,
          items: {
            type: 'object',
            properties: {
              locale: {
                type: 'string',
                maxLength: 35,
                description: 'Mã ngôn ngữ BCP-47 (ví dụ "vi", "en", "zh").',
              },
              displayName: { type: 'string', minLength: 1, maxLength: 100 },
              isDefault: { type: 'boolean' },
            },
            required: ['locale', 'displayName', 'isDefault'],
            additionalProperties: false,
          },
        },
      },
      required: ['projectId', 'languages'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const dto = await validateDto(
        PutProjectLanguagesDto,
        omitKeys(args, ['projectId']),
      );
      try {
        return await deps.localization.putLanguages(ctx.projectId, dto);
      } catch (error) {
        const response =
          error instanceof ConflictException ? error.getResponse() : null;
        if (
          response &&
          typeof response === 'object' &&
          'code' in response &&
          response.code === LANGUAGE_IN_USE
        )
          throw new ConflictException(
            `Không xóa được ngôn ngữ: action SET_LANGUAGE còn chuyển sang ngôn ngữ này. Gỡ hoặc đổi các action đó trước.\n${JSON.stringify((response as { usages?: unknown }).usages ?? [], null, 2)}`,
          );
        throw error;
      }
    },
  },
  {
    name: 'get_glossary',
    scope: 'read',
    description:
      'Đọc toàn bộ từ điển thuật ngữ (glossary) của dự án dùng trong văn bản widget dạng {t.key}.',
    inputSchema: {
      type: 'object',
      properties: { projectId: PROJECT_ID_SCHEMA },
      required: ['projectId'],
      additionalProperties: false,
    },
    async run(ctx, _args, deps) {
      return deps.localization.getGlossary(ctx.projectId);
    },
  },
  {
    name: 'upsert_glossary_terms',
    scope: 'write',
    description:
      'Thêm mới hoặc cập nhật nhiều thuật ngữ (terms) vào từ điển dự án mà KHÔNG xóa các thuật ngữ khác. Với term đã tồn tại, các ngôn ngữ truyền trong texts sẽ được cập nhật còn các ngôn ngữ không truyền được giữ nguyên.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        terms: {
          type: 'array',
          minItems: 1,
          maxItems: GLOSSARY_MAX_TERMS,
          items: {
            type: 'object',
            properties: {
              key: {
                type: 'string',
                description:
                  'Khóa thuật ngữ (bắt đầu bằng chữ, gồm chữ/số/_/., tối đa 100 ký tự).',
              },
              texts: {
                type: 'object',
                additionalProperties: {
                  type: 'string',
                  maxLength: GLOSSARY_TEXT_MAX_LENGTH,
                },
                description:
                  'Bản đồ locale -> chuỗi dịch (chỉ các locale đã cấu hình trong dự án).',
              },
            },
            required: ['key', 'texts'],
            additionalProperties: false,
          },
        },
      },
      required: ['projectId', 'terms'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const incoming = await validateDto(
        PutGlossaryDto,
        omitKeys(args, ['projectId']),
      );
      if (incoming.terms.length === 0) {
        throw new BadRequestException('"terms" phải có ít nhất 1 thuật ngữ.');
      }
      const seenKeys = new Set<string>();
      for (const term of incoming.terms) {
        if (seenKeys.has(term.key)) {
          throw new BadRequestException(
            `Trùng khóa glossary trong yêu cầu: "${term.key}".`,
          );
        }
        seenKeys.add(term.key);
      }

      const merged = await currentGlossary(deps, ctx.projectId);
      const indexByKey = new Map(merged.map((item, idx) => [item.key, idx]));

      let added = 0;
      let updated = 0;
      for (const term of incoming.terms) {
        const idx = indexByKey.get(term.key);
        if (idx === undefined) {
          indexByKey.set(term.key, merged.length);
          merged.push({ key: term.key, texts: { ...term.texts } });
          added += 1;
        } else {
          merged[idx] = {
            key: term.key,
            texts: { ...merged[idx].texts, ...term.texts },
          };
          updated += 1;
        }
      }

      const mergedDto = await validateDto(PutGlossaryDto, { terms: merged });
      const saved = await deps.localization.putGlossary(
        ctx.projectId,
        mergedDto,
      );
      return { added, updated, total: saved.length, terms: saved };
    },
  },
  {
    name: 'delete_glossary_terms',
    scope: 'write',
    description:
      'Xóa các thuật ngữ khỏi từ điển dự án theo key; các thuật ngữ khác giữ nguyên. Widget/script còn dùng {t.key} đã xóa sẽ hiện key thay vì bản dịch.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        keys: {
          type: 'array',
          minItems: 1,
          maxItems: GLOSSARY_MAX_TERMS,
          items: { type: 'string', minLength: 1, maxLength: 100 },
        },
      },
      required: ['projectId', 'keys'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const keys = Array.isArray(args.keys)
        ? args.keys.filter((key): key is string => typeof key === 'string')
        : [];
      if (!keys.length)
        throw new BadRequestException('"keys" phải có ít nhất 1 key.');
      const wanted = new Set(keys);
      const existing = await currentGlossary(deps, ctx.projectId);
      const kept = existing.filter((term) => !wanted.has(term.key));
      const found = new Set(existing.map((term) => term.key));
      const deleted = keys.filter((key) => found.has(key));
      if (deleted.length) {
        const dto = await validateDto(PutGlossaryDto, { terms: kept });
        await deps.localization.putGlossary(ctx.projectId, dto);
      }
      return {
        deleted,
        notFound: keys.filter((key) => !found.has(key)),
        total: kept.length,
      };
    },
  },
  {
    name: 'translate_glossary',
    scope: 'write',
    description:
      'Dịch AI các mục từ điển từ ngôn ngữ mặc định sang targetLocales (không tự lưu; dùng upsert_glossary_terms để lưu kết quả).',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: PROJECT_ID_SCHEMA,
        items: {
          type: 'array',
          minItems: 1,
          maxItems: 500,
          items: {
            type: 'object',
            properties: {
              key: { type: 'string' },
              source: {
                type: 'string',
                minLength: 1,
                maxLength: GLOSSARY_TEXT_MAX_LENGTH,
              },
            },
            required: ['key', 'source'],
            additionalProperties: false,
          },
        },
        targetLocales: {
          type: 'array',
          minItems: 1,
          maxItems: 50,
          items: { type: 'string' },
        },
        model: {
          type: 'string',
          maxLength: 200,
          description:
            'Model AI (tùy chọn). Bỏ trống để dùng model mặc định; nếu model không tồn tại, lỗi trả về danh sách model khả dụng.',
        },
      },
      required: ['projectId', 'items', 'targetLocales'],
      additionalProperties: false,
    },
    async run(ctx, args, deps) {
      const dto = await validateDto(
        TranslateGlossaryDto,
        omitKeys(args, ['projectId']),
      );
      return deps.localization.translateGlossary(ctx.projectId, dto);
    },
  },
];
