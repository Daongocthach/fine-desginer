/**
 * Script thiết lập Project "OPC UA Live Dashboard - 1000 Tags"
 * - Tạo Project riêng: "OPC UA Live Dashboard - 1000 Tags"
 * - Tạo Datasource test riêng: "OPC UA Simulator - 1000 Tags" trỏ tới simulator 4840
 * - Tạo WidgetDefinition 'OPC_UA_DASHBOARD'
 * - Tạo 1.000 tag riêng biệt tương ứng với NodeId ns=1;s=Live.Tag0001 -> Live.Tag1000
 *   - 700 Float: Tag0001 - Tag0700
 *   - 200 Boolean: Tag0701 - Tag0900
 *   - 100 Integer: Tag0901 - Tag1000
 * - Phân chia chuẩn 3 khu vực:
 *   - Khu vực A: Tag0001 - Tag0334 (334 tag)
 *   - Khu vực B: Tag0335 - Tag0667 (333 tag)
 *   - Khu vực C: Tag0668 - Tag1000 (333 tag)
 * - Tạo Screen startup "Live Dashboard" (1920x1080)
 * - Tạo Widget 'OPC_UA_DASHBOARD' toàn màn hình
 * - Gắn 1.000 bindings đọc từ 1.000 tag
 * - Đảm bảo IDEMPOTENT: chạy lại không nhân đôi Project / Datasource / Tag / Bindings.
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const PROJECT_NAME = 'OPC UA Live Dashboard - 1000 Tags';
const PROJECT_CODE = 'PRJ-OPCUA-1000';
const DATASOURCE_NAME = 'OPC UA Simulator - 1000 Tags';
const DATASOURCE_EXTERNAL_ID = 'opcua-simulator-1000';
const WIDGET_DEF_TYPE = 'OPC_UA_DASHBOARD';

function getTagDetails(i) {
  const padIndex = String(i).padStart(4, '0');
  const name = `Tag${padIndex}`;
  const externalId = `tag-${padIndex}`;
  const address = `ns=1;s=Live.Tag${padIndex}`;

  let area = 'Khu vực A';
  if (i >= 335 && i <= 667) area = 'Khu vực B';
  else if (i >= 668) area = 'Khu vực C';

  let dataType = 'FLOAT';
  let unit = null;
  let categoryName = '';

  const kind =
    i <= 334
      ? i <= 234
        ? 'FLOAT'
        : i <= 301
          ? 'BOOLEAN'
          : 'INTEGER'
      : i <= 667
        ? i <= 567
          ? 'FLOAT'
          : i <= 634
            ? 'BOOLEAN'
            : 'INTEGER'
        : i <= 900
          ? 'FLOAT'
          : i <= 966
            ? 'BOOLEAN'
            : 'INTEGER';

  if (kind === 'FLOAT') {
    dataType = 'FLOAT';
    const sub = i % 7;
    if (sub === 0) {
      unit = '°C';
      categoryName = 'Nhiệt độ';
    } else if (sub === 1) {
      unit = 'bar';
      categoryName = 'Áp suất';
    } else if (sub === 2) {
      unit = 'm³/h';
      categoryName = 'Lưu lượng';
    } else if (sub === 3) {
      unit = 'rpm';
      categoryName = 'Tốc độ động cơ';
    } else if (sub === 4) {
      unit = 'kW';
      categoryName = 'Công suất tiêu thụ';
    } else if (sub === 5) {
      unit = '%';
      categoryName = 'Mức chất lỏng';
    } else {
      unit = 'mm/s';
      categoryName = 'Độ rung';
    }
  } else if (kind === 'BOOLEAN') {
    dataType = 'BOOLEAN';
    unit = null;
    const sub = i % 4;
    if (sub === 0) categoryName = 'Trạng thái bơm / động cơ';
    else if (sub === 1) categoryName = 'Trạng thái van khí / xả';
    else if (sub === 2) categoryName = 'Băng chuyền hoạt động';
    else categoryName = 'Khóa an toàn liên động';
  } else {
    dataType = 'INTEGER';
    const sub = i % 3;
    if (sub === 0) {
      unit = 'pcs';
      categoryName = 'Bộ đếm sản lượng';
    } else if (sub === 1) {
      unit = 'batches';
      categoryName = 'Số mẻ sản xuất';
    } else {
      unit = 'cycles';
      categoryName = 'Số chu kỳ dập';
    }
  }

  return {
    index: i,
    padIndex,
    name,
    externalId,
    address,
    area,
    dataType,
    unit,
    categoryName,
  };
}

async function main() {
  console.log('--- KHỞI TẠO DỮ LIỆU OPC UA 1000 TAGS ---');

  // 1. Tìm hoặc lấy admin user
  const admin = await prisma.user.findUnique({
    where: { username: 'admin' },
  });
  if (!admin) {
    throw new Error('Admin user không tồn tại trong DB.');
  }

  // 2. Tìm hoặc tạo WidgetDefinition 'OPC_UA_DASHBOARD'
  await prisma.widgetDefinition.upsert({
    where: { type: WIDGET_DEF_TYPE },
    update: {
      name: 'OPC UA Live Dashboard',
      category: 'DATA',
      defaultWidth: 1920,
      defaultHeight: 1080,
    },
    create: {
      type: WIDGET_DEF_TYPE,
      name: 'OPC UA Live Dashboard',
      category: 'DATA',
      description: '3-Tab Live HMI Dashboard for 1,000 OPC UA Tags',
      icon: 'layout-dashboard',
      defaultWidth: 1920,
      defaultHeight: 1080,
      isActive: true,
      sortOrder: 10,
    },
  });
  console.log(`✓ WidgetDefinition '${WIDGET_DEF_TYPE}' đã sẵn sàng`);


  // 4. Tìm hoặc tạo Project
  let project = await prisma.project.findFirst({
    where: {
      OR: [{ name: PROJECT_NAME }, { code: PROJECT_CODE }],
    },
  });

  if (!project) {
    project = await prisma.project.create({
      data: {
        name: PROJECT_NAME,
        code: PROJECT_CODE,
        description: 'HMI Dashboard theo dõi 1.000 tag OPC UA thời gian thực chia làm 3 khu vực',
        screenWidth: 1920,
        screenHeight: 1080,
        ownerId: admin.id,
        status: 'STOPPED',
      },
    });
    console.log(`✓ Tạo mới Project: ${project.name} (${project.id})`);

    // Thêm ngôn ngữ mặc định
    await prisma.projectLanguage.createMany({
      data: [
        { projectId: project.id, locale: 'vi', displayName: 'Tiếng Việt', isDefault: true },
        { projectId: project.id, locale: 'en', displayName: 'English', isDefault: false },
        { projectId: project.id, locale: 'zh-TW', displayName: '繁體中文', isDefault: false },
        { projectId: project.id, locale: 'zh-CN', displayName: '简体中文', isDefault: false },
      ],
    });

    // Thêm quyền admin cho project
    await prisma.projectMember.create({
      data: {
        projectId: project.id,
        userId: admin.id,
        permission: 'ADMIN',
      },
    });
  } else {
    console.log(`✓ Tái sử dụng Project: ${project.name} (${project.id})`);
  }
  // Connections belong to one project.
  let datasource = await prisma.datasource.findFirst({
    where: { projectId: project.id, externalId: DATASOURCE_EXTERNAL_ID },
  });
  if (!datasource) {
    datasource = await prisma.datasource.create({
      data: {
        projectId: project.id,
        externalId: DATASOURCE_EXTERNAL_ID,
        name: DATASOURCE_NAME,
        type: 'OPC_UA',
        status: 'ACTIVE',
        config: {
          endpoint: 'opc.tcp://localhost:4840/FINE/Simulator',
          securityMode: 'None',
          securityPolicy: 'None',
          authentication: { type: 'anonymous' },
        },
      },
    });
    console.log(`✓ Tạo mới Datasource: ${datasource.name} (${datasource.id})`);
  } else {
    console.log(`✓ Tái sử dụng Datasource: ${datasource.name} (${datasource.id})`);
  }

  // 5. Kiểm tra và tạo 1.000 Tags
  const existingTags = await prisma.tag.findMany({
    where: { projectId: project.id },
    select: { id: true, externalId: true, name: true, address: true },
  });
  const existingByExternalId = new Map(existingTags.map((t) => [t.externalId, t]));

  console.log(`Số tag hiện có trong project: ${existingTags.length}/1000`);

  const tagsToCreate = [];
  for (let i = 1; i <= 1000; i++) {
    const details = getTagDetails(i);
    const existing = existingByExternalId.get(details.externalId);
    if (!existing) {
      tagsToCreate.push({
        projectId: project.id,
        datasourceId: datasource.id,
        externalId: details.externalId,
        name: details.name,
        address: details.address,
        dataType: details.dataType,
        access: 'READ',
        unit: details.unit,
        config: {
          area: details.area,
          index: details.index,
          categoryName: details.categoryName,
        },
      });
    } else {
      await prisma.tag.update({
        where: { id: existing.id },
        data: {
          dataType: details.dataType,
          unit: details.unit,
          config: {
            area: details.area,
            index: details.index,
            categoryName: details.categoryName,
          },
        },
      });
    }
  }

  if (tagsToCreate.length > 0) {
    console.log(`Đang tạo thêm ${tagsToCreate.length} tags mới...`);
    // Chia batch 500 để insert mượt mà
    for (let b = 0; b < tagsToCreate.length; b += 500) {
      const batch = tagsToCreate.slice(b, b + 500);
      await prisma.tag.createMany({ data: batch });
    }
    console.log(`✓ Đã tạo đủ ${tagsToCreate.length} tags.`);
  }

  // Lấy lại danh sách 1.000 tag đầy đủ
  const allTags = await prisma.tag.findMany({
    where: { projectId: project.id },
    orderBy: { externalId: 'asc' },
  });
  console.log(`✓ Tổng số tag trong project hiện tại: ${allTags.length}`);

  // Phân bổ tag theo 3 khu vực kiểm tra
  const areaA = allTags.filter((_, idx) => idx < 334);
  const areaB = allTags.filter((_, idx) => idx >= 334 && idx < 667);
  const areaC = allTags.filter((_, idx) => idx >= 667);
  console.log(`  - Khu vực A: ${areaA.length} tags (${areaA[0].name} -> ${areaA[areaA.length - 1].name})`);
  console.log(`  - Khu vực B: ${areaB.length} tags (${areaB[0].name} -> ${areaB[areaB.length - 1].name})`);
  console.log(`  - Khu vực C: ${areaC.length} tags (${areaC[0].name} -> ${areaC[areaC.length - 1].name})`);

  // 6. Tìm hoặc tạo Screen "Live Dashboard"
  let screen = await prisma.screen.findFirst({
    where: { projectId: project.id, isStartup: true },
  });
  if (!screen) {
    screen = await prisma.screen.create({
      data: {
        projectId: project.id,
        name: 'Live Dashboard',
        type: 'PAGE',
        width: 1920,
        height: 1080,
        isStartup: true,
        background: '#090d16',
        config: { showInNavigation: true },
      },
    });
    console.log(`✓ Tạo mới Screen: ${screen.name} (${screen.id})`);
  } else {
    console.log(`✓ Tái sử dụng Screen: ${screen.name} (${screen.id})`);
  }

  // 7. Tìm hoặc tạo Widget trên screen
  let widget = await prisma.widget.findFirst({
    where: { screenId: screen.id, type: WIDGET_DEF_TYPE },
  });
  if (!widget) {
    widget = await prisma.widget.create({
      data: {
        screenId: screen.id,
        type: WIDGET_DEF_TYPE,
        name: 'OPC UA Live Dashboard',
        x: 0,
        y: 0,
        width: 1920,
        height: 1080,
        zIndex: 1,
        config: {
          title: PROJECT_NAME,
          refreshRateMs: 2000,
        },
      },
    });
    console.log(`✓ Tạo mới Widget: ${widget.name} (${widget.id})`);
  } else {
    console.log(`✓ Tái sử dụng Widget: ${widget.name} (${widget.id})`);
  }

  // 8. Kiểm tra và tạo 1.000 Bindings cho Widget
  const existingBindings = await prisma.widgetBinding.findMany({
    where: { widgetId: widget.id },
    select: { id: true, tagId: true, property: true },
  });
  const boundTagIds = new Set(existingBindings.map((b) => b.tagId));
  console.log(`Số bindings hiện có trên widget: ${existingBindings.length}/1000`);

  const bindingsToCreate = [];
  for (let i = 0; i < allTags.length; i++) {
    const tag = allTags[i];
    if (!boundTagIds.has(tag.id)) {
      bindingsToCreate.push({
        widgetId: widget.id,
        tagId: tag.id,
        property: `tag_${String(i + 1).padStart(4, '0')}`,
        bindingType: 'READ',
        config: {},
      });
    }
  }

  if (bindingsToCreate.length > 0) {
    console.log(`Đang tạo thêm ${bindingsToCreate.length} bindings mới...`);
    for (let b = 0; b < bindingsToCreate.length; b += 500) {
      const batch = bindingsToCreate.slice(b, b + 500);
      await prisma.widgetBinding.createMany({ data: batch });
    }
    console.log(`✓ Đã tạo đủ ${bindingsToCreate.length} bindings.`);
  }

  const finalBindingsCount = await prisma.widgetBinding.count({
    where: { widgetId: widget.id },
  });
  console.log(`✓ Tổng số bindings trên widget: ${finalBindingsCount}`);

  console.log('\n======================================================');
  console.log('HOÀN THÀNH THIẾT LẬP DỮ LIỆU THÀNH CÔNG!');
  console.log(`Project ID    : ${project.id}`);
  console.log(`Project Name  : ${project.name}`);
  console.log(`Datasource ID : ${datasource.id}`);
  console.log(`Screen ID     : ${screen.id}`);
  console.log(`Widget ID     : ${widget.id}`);
  console.log(`Total Tags    : ${allTags.length}`);
  console.log('======================================================\n');
}

main()
  .catch((err) => {
    console.error('Lỗi khi thiết lập dữ liệu:', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
