/**
 * Giao diện dạng card cho Project 10k Tags (PRJ-10K-TAGS): 10.000 tag chia ra
 * 50 màn hình, mỗi màn hình 200 tag = 20 card × 10 tag. Mỗi tag là hai TEXT
 * chuẩn: tên tag và giá trị live (binding `text` gắn đúng tag đó).
 * Thanh trên cùng có điều hướng phân trang (Trang trước, Trang sau, Chọn trang nhanh)
 *
 * Chỉ dùng widget có sẵn: PANEL, TEXT, NAVIGATION_BUTTON.
 *
 * Chạy (trong designer-server/):
 *   node scripts/setup-10k-tag-cards.cjs
 */

const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const PROJECT_CODE = 'PRJ-10K-TAGS';
const TAGS_PER_SCREEN = 200;
const TAGS_PER_CARD = 10;
const CARD_COLUMNS = 5;
const CARD_ROWS = 4;

const SCREEN = { width: 1920, height: 1080, background: '#0B1220' };
const MARGIN = 20;
const GAP = 12;
const HEADER = { y: 15, height: 60 };
const BODY_TOP = HEADER.y + HEADER.height + 15;

const COLORS = {
  accent: '#38BDF8',
  title: '#F1F5F9',
  name: '#94A3B8',
  value: '#E2E8F0',
  card: 'rgba(15, 23, 42, 0.85)',
  cardBorder: '#1E293B',
  header: 'rgba(17, 28, 53, 0.95)',
  button: 'rgba(30, 41, 59, 0.9)',
  buttonActiveText: '#0B1220',
};

const pad5 = (n) => String(n).padStart(5, '0');

function valueTransform(tag) {
  const unit = tag.unit ? ` ${tag.unit}` : '';
  const type = tag.dataType ? tag.dataType.toUpperCase() : 'FLOAT';
  if (type === 'BOOLEAN' || type === 'BOOL')
    return {
      rules: [
        { op: '==', value: true, result: 'BẬT' },
        { op: '==', value: false, result: 'TẮT' },
      ],
    };
  if (type.startsWith('INT') || type.startsWith('UINT')) return unit ? { format: `{value}${unit}` } : {};
  return { decimals: 2, ...(unit ? { format: `{value}${unit}` } : {}) };
}

function textWidget(screenId, parentWidgetId, name, box, config) {
  return {
    id: randomUUID(),
    screenId,
    parentWidgetId,
    type: 'TEXT',
    name,
    ...box,
    zIndex: 2,
    config,
  };
}

async function backup(project) {
  const screens = await prisma.screen.findMany({
    where: { projectId: project.id },
    include: { widgets: { include: { bindings: true, actions: true, translations: true } }, document: true },
  });
  const dir = path.join(__dirname, '..', '.local', 'backups');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `perf-screens-${project.code}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(file, JSON.stringify({ projectId: project.id, code: project.code, screens }, null, 2));
  return { file, screens };
}

/** Widgets of one screen: header with navigation, then 20 cards of 10 tags. */
function screenWidgets(screen, index, pages, tags) {
  const widgets = [];
  const actions = [];
  const bindings = [];
  const first = tags[0].name;
  const last = tags[tags.length - 1].name;

  widgets.push({
    id: randomUUID(),
    screenId: screen.id,
    parentWidgetId: null,
    type: 'PANEL',
    name: 'Thanh tiêu đề',
    x: MARGIN,
    y: HEADER.y,
    width: SCREEN.width - MARGIN * 2,
    height: HEADER.height,
    zIndex: 0,
    config: { background: COLORS.header, borderColor: COLORS.cardBorder, borderWidth: 1, radius: 10, shadow: false },
  });

  widgets.push(
    textWidget(
      screen.id,
      null,
      'Tiêu đề màn hình',
      { x: MARGIN + 20, y: HEADER.y + 7, width: 680, height: 46 },
      {
        text: `FINE SCADA · 10.000 TAG · Trang ${index + 1}/${pages.length} (${first} – ${last})`,
        fontSize: 18,
        color: COLORS.accent,
        align: 'left',
      },
    ),
  );

  // Navigation buttons:
  // First (Trang 1), Prev, Next, Last (Trang 50) + Jump buttons nearby
  const navTargets = [];
  navTargets.push({ label: '« Trang đầu (1)', pageIndex: 0 });
  if (index > 0) {
    navTargets.push({ label: `‹ Trước (${index})`, pageIndex: index - 1 });
  }
  navTargets.push({ label: `Trang ${index + 1}`, pageIndex: index, current: true });
  if (index < pages.length - 1) {
    navTargets.push({ label: `Sau (${index + 2}) ›`, pageIndex: index + 1 });
  }
  navTargets.push({ label: `Trang cuối (${pages.length}) »`, pageIndex: pages.length - 1 });

  const buttonWidth = 140;
  const buttonGap = 8;
  const buttonsTotalWidth = navTargets.length * buttonWidth + (navTargets.length - 1) * buttonGap;
  const buttonsLeft = SCREEN.width - MARGIN - 15 - buttonsTotalWidth;

  navTargets.forEach((btn, btnIdx) => {
    const targetPage = pages[btn.pageIndex];
    const isCurrent = btn.current;
    const btnId = randomUUID();
    widgets.push({
      id: btnId,
      screenId: screen.id,
      parentWidgetId: null,
      type: 'NAVIGATION_BUTTON',
      name: `Nút ${btn.label}`,
      x: buttonsLeft + btnIdx * (buttonWidth + buttonGap),
      y: HEADER.y + 10,
      width: buttonWidth,
      height: 40,
      zIndex: 3,
      config: {
        text: btn.label,
        targetScreenId: targetPage.screen.id,
        background: isCurrent ? COLORS.accent : COLORS.button,
        textColor: isCurrent ? COLORS.buttonActiveText : COLORS.value,
        borderColor: COLORS.accent,
      },
    });
    actions.push({
      id: randomUUID(),
      widgetId: btnId,
      event: 'click',
      action: 'navigate_screen',
      target: targetPage.screen.id,
      config: {},
    });
  });

  const bodyHeight = SCREEN.height - BODY_TOP - MARGIN;
  const cardWidth = Math.floor((SCREEN.width - MARGIN * 2 - GAP * (CARD_COLUMNS - 1)) / CARD_COLUMNS);
  const cardHeight = Math.floor((bodyHeight - GAP * (CARD_ROWS - 1)) / CARD_ROWS);
  const titleHeight = 28;
  const rowHeight = Math.floor((cardHeight - titleHeight - 14) / TAGS_PER_CARD);

  for (let card = 0; card * TAGS_PER_CARD < tags.length; card++) {
    const cardTags = tags.slice(card * TAGS_PER_CARD, (card + 1) * TAGS_PER_CARD);
    const x = MARGIN + (card % CARD_COLUMNS) * (cardWidth + GAP);
    const y = BODY_TOP + Math.floor(card / CARD_COLUMNS) * (cardHeight + GAP);
    const area = cardTags[0].config?.area ?? cardTags[0].config?.group ?? '';
    const panelId = randomUUID();
    widgets.push({
      id: panelId,
      screenId: screen.id,
      parentWidgetId: null,
      type: 'PANEL',
      name: `Card ${cardTags[0].name}–${cardTags[cardTags.length - 1].name}`,
      x,
      y,
      width: cardWidth,
      height: cardHeight,
      zIndex: 1,
      config: { background: COLORS.card, borderColor: COLORS.cardBorder, borderWidth: 1, radius: 10, shadow: false },
    });
    widgets.push(
      textWidget(
        screen.id,
        panelId,
        `Tiêu đề card ${cardTags[0].name}`,
        { x: x + 12, y: y + 6, width: cardWidth - 24, height: titleHeight },
        {
          text: `${cardTags[0].name} – ${cardTags[cardTags.length - 1].name}${area ? ` · ${area}` : ''}`,
          fontSize: 13,
          color: COLORS.accent,
          align: 'left',
        },
      ),
    );
    cardTags.forEach((tag, row) => {
      const rowY = y + titleHeight + 8 + row * rowHeight;
      widgets.push(
        textWidget(
          screen.id,
          panelId,
          tag.name,
          { x: x + 12, y: rowY, width: 120, height: rowHeight },
          { text: tag.name, fontSize: 11, fontWeight: 600, color: COLORS.name, align: 'left' },
        ),
      );
      const value = textWidget(
        screen.id,
        panelId,
        `Giá trị ${tag.name}`,
        { x: x + 132, y: rowY, width: cardWidth - 144, height: rowHeight },
        { text: '--', fontSize: 12, color: COLORS.value, align: 'right' },
      );
      widgets.push(value);
      bindings.push({
        id: randomUUID(),
        widgetId: value.id,
        property: 'text',
        tagId: tag.id,
        bindingType: 'READ',
        config: valueTransform(tag),
      });
    });
  }
  return { widgets, actions, bindings };
}

async function main() {
  const project = await prisma.project.findUnique({
    where: { code: PROJECT_CODE },
    select: { id: true, code: true, name: true },
  });
  if (!project) throw new Error(`Không tìm thấy project ${PROJECT_CODE}`);
  const tags = await prisma.tag.findMany({
    where: { projectId: project.id },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: { id: true, name: true, dataType: true, unit: true, config: true },
  });
  console.log(`Tìm thấy ${tags.length} tag của project ${project.name}`);
  const { file, screens } = await backup(project);
  const pageCount = Math.ceil(tags.length / TAGS_PER_SCREEN);

  console.log(`Bắt đầu tạo ${pageCount} màn hình card tương tự 1k tags...`);

  // Step 1: Chuẩn bị danh sách screens
  const startup = screens.find((screen) => screen.isStartup) ?? screens[0];
  const others = screens.filter((screen) => screen.id !== startup?.id).map((screen) => screen.id);
  if (others.length) {
    await prisma.screen.deleteMany({ where: { id: { in: others } } });
  }
  if (startup) {
    await prisma.widget.deleteMany({ where: { screenId: startup.id } });
    await prisma.screenDocumentRow.deleteMany({ where: { screenId: startup.id } });
  }

  const pages = [];
  for (let index = 0; index < pageCount; index++) {
    const pageTags = tags.slice(index * TAGS_PER_SCREEN, (index + 1) * TAGS_PER_SCREEN);
    const label = `${pageTags[0].name}–${pageTags[pageTags.length - 1].name.slice(-5)}`;
    const data = {
      name: `Tags ${pad5(index * TAGS_PER_SCREEN + 1)}-${pad5(index * TAGS_PER_SCREEN + pageTags.length)}`,
      type: 'PAGE',
      width: SCREEN.width,
      height: SCREEN.height,
      isStartup: index === 0,
      background: SCREEN.background,
      config: { showInNavigation: true, title: label },
    };
    const screen =
      index === 0 && startup
        ? await prisma.screen.update({ where: { id: startup.id }, data: { ...data, designVersion: { increment: 1 } } })
        : await prisma.screen.create({ data: { ...data, projectId: project.id } });
    pages.push({ screen, label, tags: pageTags });
  }

  console.log(`Đã tạo xong ${pages.length} màn hình trống. Tiến hành tạo widgets và bindings theo từng trang...`);

  let totalWidgets = 0;
  for (const [index, page] of pages.entries()) {
    const { widgets, actions, bindings } = screenWidgets(page.screen, index, pages, page.tags);
    await prisma.$transaction(async (tx) => {
      await tx.widget.createMany({ data: widgets.filter((w) => !w.parentWidgetId) });
      await tx.widget.createMany({ data: widgets.filter((w) => w.parentWidgetId) });
      await tx.widgetAction.createMany({ data: actions });
      await tx.widgetBinding.createMany({ data: bindings });
    }, { timeout: 60_000 });
    totalWidgets += widgets.length;
    if ((index + 1) % 10 === 0 || index + 1 === pages.length) {
      console.log(`  Đã xử lý ${index + 1}/${pages.length} màn hình (${totalWidgets} widgets)...`);
    }
  }

  console.log(
    `✓ Hoàn tất cấu hình ${PROJECT_CODE}: ${tags.length} tag, ${pages.length} màn hình, ${totalWidgets} widget. Backup: ${path.relative(process.cwd(), file)}`,
  );
}

main()
  .catch((error) => {
    console.error('Lỗi:', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
