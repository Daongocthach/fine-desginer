/**
 * Giao diện tối giản cho 3 project kiểm thử hiệu năng (PRJ-1K-TAGS,
 * PRJ-10K-TAGS, PRJ-50K-TAGS): mỗi project chỉ còn một màn hình "Main" chứa
 * một TAG_TABLE ở chế độ danh sách tag (`rowSource: 'tags'`). Bảng liệt kê
 * toàn bộ tag của project, phân trang phía server và chỉ đọc live các tag của
 * trang đang xem, nên dùng được cho cả 1k, 10k và 50k tag.
 *
 * Màu chữ/tiêu đề/header được đặt sáng vì nền màn hình là màu tối.
 *
 * Trước khi sửa, màn hình và widget hiện có của từng project được lưu ra
 * .local/backups/perf-screens-<code>-<thời gian>.json.
 *
 * Chạy (trong designer-server/):
 *   node scripts/setup-performance-tag-tables.cjs
 * Sau đó publish lại project trong designer để runtime dùng giao diện mới.
 */

const fs = require('node:fs');
const path = require('node:path');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const PROJECT_CODES = ['PRJ-1K-TAGS', 'PRJ-10K-TAGS', 'PRJ-50K-TAGS'];
const SCREEN_BACKGROUND = '#0B1220';
const MARGIN = 20;
const PAGE_SIZE = 25;

/** Bảng sáng trên nền tối: mọi màu chữ đều đặt tường minh. */
const TABLE_COLORS = {
  titleColor: '#F8FAFC',
  textColor: '#E2E8F0',
  headerBackground: '#1E293B',
  headerColor: '#CBD5E1',
  dividerColor: '#334155',
};

function backupDir() {
  const dir = path.join(__dirname, '..', '.local', 'backups');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

async function backupScreens(project) {
  const screens = await prisma.screen.findMany({
    where: { projectId: project.id },
    include: { widgets: { include: { bindings: true, actions: true, translations: true } }, document: true },
  });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = path.join(backupDir(), `perf-screens-${project.code}-${stamp}.json`);
  fs.writeFileSync(file, JSON.stringify({ projectId: project.id, code: project.code, screens }, null, 2));
  return { file, screens };
}

async function rebuild(code) {
  const project = await prisma.project.findUnique({
    where: { code },
    select: { id: true, code: true, name: true, screenWidth: true, screenHeight: true },
  });
  if (!project) {
    console.warn(`- ${code}: không tìm thấy project, bỏ qua.`);
    return;
  }
  const tagCount = await prisma.tag.count({ where: { projectId: project.id } });
  const { file, screens } = await backupScreens(project);
  const width = project.screenWidth || 1920;
  const height = project.screenHeight || 1080;

  await prisma.$transaction(
    async (tx) => {
      // Giữ màn hình khởi động (id ổn định cho link/runtime), xoá các màn hình còn lại.
      const startup = screens.find((screen) => screen.isStartup) ?? screens[0];
      const others = screens.filter((screen) => screen.id !== startup?.id).map((screen) => screen.id);
      if (others.length) await tx.screen.deleteMany({ where: { id: { in: others } } });

      const screen = startup
        ? await tx.screen.update({
            where: { id: startup.id },
            data: {
              name: 'Main',
              type: 'PAGE',
              width,
              height,
              isStartup: true,
              background: SCREEN_BACKGROUND,
              designVersion: { increment: 1 },
            },
          })
        : await tx.screen.create({
            data: {
              projectId: project.id,
              name: 'Main',
              type: 'PAGE',
              width,
              height,
              isStartup: true,
              background: SCREEN_BACKGROUND,
              config: {},
            },
          });

      // Widget cũ (binding/action/bản dịch xoá theo cascade). Document được dựng lại
      // từ widget khi mở, nên xoá bản cũ để không lệch với widget mới.
      await tx.widget.deleteMany({ where: { screenId: screen.id } });
      await tx.screenDocumentRow.deleteMany({ where: { screenId: screen.id } });

      await tx.widget.create({
        data: {
          screenId: screen.id,
          type: 'TAG_TABLE',
          name: 'Bảng dữ liệu tag',
          x: MARGIN,
          y: MARGIN,
          width: width - MARGIN * 2,
          height: height - MARGIN * 2,
          zIndex: 0,
          config: {
            title: `${project.name} · ${tagCount.toLocaleString('vi-VN')} tag`,
            rowSource: 'tags',
            tagFilter: '',
            tagColumns: ['name', 'address', 'dataType', 'unit', 'value', 'quality', 'updatedAt'],
            pagingMode: 'pagination',
            pageSize: PAGE_SIZE,
            ...TABLE_COLORS,
          },
        },
      });
    },
    { timeout: 60_000 },
  );

  console.log(`✓ ${code}: ${tagCount.toLocaleString('vi-VN')} tag, 1 màn hình, 1 bảng. Backup: ${path.relative(process.cwd(), file)}`);
}

async function main() {
  for (const code of PROJECT_CODES) await rebuild(code);
  console.log('Xong. Publish lại từng project để runtime dùng giao diện mới.');
}

main()
  .catch((error) => {
    console.error('Lỗi:', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
