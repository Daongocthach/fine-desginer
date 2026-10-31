/**
 * Script thiết lập Project với 50.000 Tags cho FINE Designer.
 *
 * Tính năng:
 * - Tạo hoặc tái sử dụng Project "Project 50k Tags" (PRJ-50K-TAGS)
 * - Tái sử dụng hoặc tạo Datasource trỏ tới OPC UA Simulator
 * - Tạo đầy đủ cấu hình Project: ngôn ngữ (vi, en, zh-TW, zh-CN), thành viên (admin, engineer, operator), vai trò runtime, màn hình chính (Main)
 * - Tạo 50.000 tags phân bổ chuẩn theo 100 Group (mỗi Group 500 tag, chuẩn theo LOAD_GROUP_SIZE của OPC UA Simulator):
 *   - NodeId chuẩn: ns=1;s=FineSimulator.Load.Tag00001 -> ns=1;s=FineSimulator.Load.Tag50000
 *   - Phân bổ kiểu dữ liệu công nghiệp: DOUBLE, FLOAT, INT32, BOOLEAN, STRING kèm đơn vị đo và config path tương ứng
 * - Chèn dữ liệu theo từng batch 5.000 bản ghi để tối ưu hiệu năng và bộ nhớ.
 * - Idempotent: chạy lại an toàn, nếu project đã có đủ 50k tags sẽ không chèn trùng.
 *
 * Chạy lệnh:
 *   node scripts/setup-50k-tags-project.cjs
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const PROJECT_NAME = 'Project 50k Tags';
const PROJECT_CODE = 'PRJ-50K-TAGS';
const TOTAL_TAGS = 50000;
const BATCH_SIZE = 5000;
const LOAD_GROUP_SIZE = 500;

function generateTag(projectId, datasourceId, i) {
  const padIndex = String(i).padStart(5, '0');
  const groupNum = Math.floor((i - 1) / LOAD_GROUP_SIZE) + 1;
  const groupName = `Group${String(groupNum).padStart(3, '0')}`;
  const tagName = `Tag${padIndex}`;
  const externalId = `ns=1;s=FineSimulator.Load.Tag${padIndex}`;
  const address = `ns=1;s=FineSimulator.Load.Tag${padIndex}`;

  // Phân bổ kiểu dữ liệu:
  // 1..30000 (60%): DOUBLE & FLOAT
  // 30001..40000 (20%): INT32
  // 40001..48000 (16%): BOOLEAN
  // 48001..50000 (4%): STRING
  let dataType = 'DOUBLE';
  let unit = null;
  let access = 'READ_WRITE';

  if (i <= 30000) {
    dataType = i % 2 === 0 ? 'DOUBLE' : 'FLOAT';
    const sub = i % 8;
    switch (sub) {
      case 0:
        unit = '°C';
        break;
      case 1:
        unit = 'bar';
        break;
      case 2:
        unit = 'm³/h';
        break;
      case 3:
        unit = 'rpm';
        break;
      case 4:
        unit = 'kW';
        break;
      case 5:
        unit = '%';
        break;
      case 6:
        unit = 'mm/s';
        break;
      default:
        unit = 'Hz';
        break;
    }
  } else if (i <= 40000) {
    dataType = 'INT32';
    const sub = i % 4;
    switch (sub) {
      case 0:
        unit = 'pcs';
        break;
      case 1:
        unit = 'batches';
        break;
      case 2:
        unit = 'cycles';
        break;
      default:
        unit = null;
        break;
    }
  } else if (i <= 48000) {
    dataType = 'BOOLEAN';
    unit = null;
  } else {
    dataType = 'STRING';
    access = 'READ';
    unit = null;
  }

  return {
    projectId,
    datasourceId,
    externalId,
    name: tagName,
    address,
    dataType,
    access,
    unit,
    config: {
      path: ['FineSimulator', 'Load', groupName, tagName],
      protocol: 'OPC_UA',
      nodeClass: 'Variable',
      browseName: `1:${tagName}`,
      displayName: `Tag ${padIndex}`,
      group: groupName,
      index: i,
    },
  };
}

async function main() {
  const startedAt = Date.now();
  console.log(`\n======================================================`);
  console.log(`  BẮT ĐẦU KHỞI TẠO PROJECT ${TOTAL_TAGS.toLocaleString()} TAGS`);
  console.log(`======================================================\n`);

  // 1. Tìm hoặc kiểm tra người dùng
  const admin = await prisma.user.findFirst({
    where: { OR: [{ role: 'ADMIN' }, { username: 'admin' }] },
  });
  if (!admin) {
    throw new Error('Không tìm thấy tài khoản admin trong CSDL.');
  }

  const engineer = await prisma.user.findFirst({
    where: { username: 'engineer' },
  });
  const operator = await prisma.user.findFirst({
    where: { username: 'operator' },
  });


  // 3. Tìm hoặc tạo Project
  let project = await prisma.project.findFirst({
    where: {
      OR: [{ code: PROJECT_CODE }, { name: PROJECT_NAME }],
    },
  });

  if (!project) {
    project = await prisma.project.create({
      data: {
        name: PROJECT_NAME,
        code: PROJECT_CODE,
        description: 'Dự án quy mô lớn với 50.000 tags OPC UA cho thử nghiệm hiệu năng và giám sát SCADA',
        screenWidth: 1920,
        screenHeight: 1080,
        ownerId: admin.id,
        status: 'STOPPED',
      },
    });
    console.log(`✓ Đã tạo Project mới: ${project.name} (${project.id}, code: ${project.code})`);

    // Ngôn ngữ dự án
    await prisma.projectLanguage.createMany({
      data: [
        { projectId: project.id, locale: 'vi', displayName: 'Tiếng Việt', isDefault: true },
        { projectId: project.id, locale: 'en', displayName: 'English', isDefault: false },
        { projectId: project.id, locale: 'zh-TW', displayName: '繁體中文', isDefault: false },
        { projectId: project.id, locale: 'zh-CN', displayName: '简体中文', isDefault: false },
      ],
      skipDuplicates: true,
    });

    // Quyền thành viên cho các user
    const membersToCreate = [
      { projectId: project.id, userId: admin.id, permission: 'ADMIN' },
    ];
    if (engineer && engineer.id !== admin.id) {
      membersToCreate.push({ projectId: project.id, userId: engineer.id, permission: 'ADMIN' });
    }
    if (operator && operator.id !== admin.id) {
      membersToCreate.push({ projectId: project.id, userId: operator.id, permission: 'VIEW' });
    }
    await prisma.projectMember.createMany({
      data: membersToCreate,
      skipDuplicates: true,
    });

    // Runtime roles mặc định
    await prisma.projectRuntimeRole.createMany({
      data: [
        { projectId: project.id, code: 'VIEWER', name: 'Viewer', canWrite: false, sortOrder: 10 },
        { projectId: project.id, code: 'OPERATOR', name: 'Operator', canWrite: true, sortOrder: 20 },
        { projectId: project.id, code: 'SUPERVISOR', name: 'Supervisor', canWrite: true, sortOrder: 30 },
      ],
      skipDuplicates: true,
    });

    // Màn hình khởi động mặc định
    await prisma.screen.create({
      data: {
        projectId: project.id,
        name: 'Main',
        type: 'PAGE',
        width: 1920,
        height: 1080,
        isStartup: true,
        background: '#0B1220',
        config: { showInNavigation: true },
      },
    });
    console.log(`✓ Đã thiết lập ngôn ngữ, thành viên và runtime roles.`);
  } else {
    console.log(`✓ Tái sử dụng Project hiện có: ${project.name} (${project.id}, code: ${project.code})`);
  }
  // Connections belong to one project.
  let datasource = await prisma.datasource.findFirst({
    where: {
      projectId: project.id,
      OR: [
        { externalId: 'opc_ua-1790305145182' },
        { name: 'OPC UA Simulator' },
      ],
    },
  });

  if (!datasource) {
    datasource = await prisma.datasource.create({
      data: {
        projectId: project.id,
        externalId: 'opc_ua-simulator',
        name: 'OPC UA Simulator',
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
    console.log(`✓ Đã tạo Datasource mới: ${datasource.name} (${datasource.id})`);
  } else {
    console.log(`✓ Sử dụng Datasource hiện có: ${datasource.name} (${datasource.id})`);
  }

  // 3.1 Tìm hoặc tạo Screen Main và gắn Widget Bảng hiển thị tags
  let screen = await prisma.screen.findFirst({
    where: { projectId: project.id, isStartup: true },
  });
  if (!screen) {
    screen = await prisma.screen.create({
      data: {
        projectId: project.id,
        name: 'Main',
        type: 'PAGE',
        width: 1920,
        height: 1080,
        isStartup: true,
        background: '#0B1220',
        config: { showInNavigation: true },
      },
    });
  }

  let widget = await prisma.widget.findFirst({
    where: { screenId: screen.id, type: 'TAG_TABLE' },
  });
  if (!widget) {
    widget = await prisma.widget.create({
      data: {
        screenId: screen.id,
        type: 'TAG_TABLE',
        name: 'Bảng Giám Sát 50.000 Tags',
        x: 0,
        y: 0,
        width: 1920,
        height: 1080,
        zIndex: 1,
        config: {
          title: 'Bảng Giám Sát 50.000 Tags OPC UA',
          rowSource: 'tags',
          tagColumns: ['name', 'value', 'quality', 'updatedAt'],
          tagDatasourceId: datasource.id,
          pageSize: 20,
        },
      },
    });
    console.log(`✓ Đã tạo Widget 'TAG_TABLE' trên màn hình ${screen.name} (${widget.id})`);
  } else {
    console.log(`✓ Widget 'TAG_TABLE' đã có sẵn trên màn hình ${screen.name}`);
  }

  // 4. Kiểm tra số lượng tag hiện có
  const currentCount = await prisma.tag.count({
    where: { projectId: project.id },
  });
  console.log(`\nSố tag hiện có trong project: ${currentCount.toLocaleString()} / ${TOTAL_TAGS.toLocaleString()}`);

  if (currentCount >= TOTAL_TAGS) {
    console.log(`✓ Project đã có đủ ${currentCount.toLocaleString()} tags. Không cần tạo thêm.`);
  } else {
    // Tìm các externalId đã tồn tại để tránh insert duplicate
    console.log('Đang kiểm tra danh sách tag đã tồn tại...');
    const existingTags = await prisma.tag.findMany({
      where: { projectId: project.id },
      select: { externalId: true },
    });
    const existingSet = new Set(existingTags.map((t) => t.externalId));

    console.log(`Cần tạo thêm: ${(TOTAL_TAGS - existingSet.size).toLocaleString()} tags.`);
    console.log(`Đang sinh dữ liệu và ghi vào CSDL theo từng batch ${BATCH_SIZE.toLocaleString()}...`);

    let currentBatch = [];
    let insertedTotal = 0;
    const batchStart = Date.now();

    for (let i = 1; i <= TOTAL_TAGS; i++) {
      const padIndex = String(i).padStart(5, '0');
      const externalId = `ns=1;s=FineSimulator.Load.Tag${padIndex}`;
      if (existingSet.has(externalId)) continue;

      currentBatch.push(generateTag(project.id, datasource.id, i));

      if (currentBatch.length >= BATCH_SIZE) {
        const stepStart = Date.now();
        await prisma.tag.createMany({
          data: currentBatch,
          skipDuplicates: true,
        });
        insertedTotal += currentBatch.length;
        const percent = Math.round(((existingSet.size + insertedTotal) / TOTAL_TAGS) * 100);
        console.log(
          `  -> Đã ghi ${insertedTotal.toLocaleString()} tags mới (${percent}% hoàn thành, batch mất ${Date.now() - stepStart}ms)`,
        );
        currentBatch = [];
      }
    }

    if (currentBatch.length > 0) {
      await prisma.tag.createMany({
        data: currentBatch,
        skipDuplicates: true,
      });
      insertedTotal += currentBatch.length;
    }

    console.log(`✓ Hoàn tất ghi dữ liệu tags trong ${((Date.now() - batchStart) / 1000).toFixed(1)}s.`);
  }

  const finalCount = await prisma.tag.count({
    where: { projectId: project.id },
  });

  const durationSec = ((Date.now() - startedAt) / 1000).toFixed(2);
  console.log(`\n======================================================`);
  console.log(`  HOÀN THÀNH THÀNH CÔNG! (${durationSec}s)`);
  console.log(`------------------------------------------------------`);
  console.log(`  Project ID    : ${project.id}`);
  console.log(`  Project Name  : ${project.name}`);
  console.log(`  Project Code  : ${project.code}`);
  console.log(`  Datasource ID : ${datasource.id}`);
  console.log(`  Total Tags    : ${finalCount.toLocaleString()}`);
  console.log(`  NodeId format : ns=1;s=FineSimulator.Load.Tag00001 -> Tag50000`);
  console.log(`  Groups        : Group001 -> Group100 (500 tags/group)`);
  console.log(`======================================================\n`);
}

main()
  .catch((err) => {
    console.error('Lỗi khi thiết lập project 50k tags:', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
