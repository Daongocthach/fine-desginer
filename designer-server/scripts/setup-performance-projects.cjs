/**
 * Script thiết lập 3 Project kiểm thử hiệu năng cho FINE Designer:
 * 1. Project 1k Tags (PRJ-1K-TAGS): 1.000 tags (3 Khu vực A, B, C)
 * 2. Project 10k Tags (PRJ-10K-TAGS): 10.000 tags (20 Nhóm)
 * 3. Project 50k Tags (PRJ-50K-TAGS): 50.000 tags (100 Nhóm)
 *
 * Mỗi project được trang bị đầy đủ các widget chuẩn có sẵn của FINE Designer:
 * - Màn hình 1 'Main': PANEL, NUMERIC_VALUE, MOTOR, PUMP, VALVE, FAN, CONVEYOR, TANK, GAUGE, LINEAR_GAUGE, PROGRESS_BAR, REALTIME_TREND, TAG_TABLE, DATETIME, LANGUAGE_SELECTOR, NAVIGATION_BUTTON.
 * - Màn hình 2 'Details': TAG_TABLE, ALARM_LIST, ALARM_INFO, INDICATOR, LED, GAUGE, PROGRESS_BAR, DATETIME, NAVIGATION_BUTTON.
 *
 * Chạy lệnh:
 *   node scripts/setup-performance-projects.cjs
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { redesignProject, PROJECTS_REBUILD } = require('./redesign-performance-projects.cjs');

const BATCH_SIZE = 5000;
const LOAD_GROUP_SIZE = 500;

const PROJECTS_CONFIG = [
  {
    name: 'Project 1k Tags',
    code: 'PRJ-1K-TAGS',
    totalTags: 1000,
    description: 'Dự án kiểm thử hiệu năng với 1.000 tags OPC UA (Khu vực A, B, C) và giao diện bảng hiển thị live',
    thumbnailUrl: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=320&auto=format&fit=crop&q=80',
    tagGenerator: (projectId, datasourceId, i) => {
      const padIndex = String(i).padStart(4, '0');
      const tagName = `Tag${padIndex}`;
      const externalId = `ns=1;s=Live.Tag${padIndex}`;
      const address = `ns=1;s=Live.Tag${padIndex}`;

      let area = 'Khu vực A';
      if (i > 667) area = 'Khu vực C';
      else if (i > 334) area = 'Khu vực B';

      let dataType = 'FLOAT';
      let unit = '°C';
      const sub = i % 7;
      if (sub === 0) {
        dataType = 'FLOAT';
        unit = '°C';
      } else if (sub === 1) {
        dataType = 'FLOAT';
        unit = 'bar';
      } else if (sub === 2) {
        dataType = 'FLOAT';
        unit = 'm³/h';
      } else if (sub === 3) {
        dataType = 'FLOAT';
        unit = 'rpm';
      } else if (sub === 4) {
        dataType = 'FLOAT';
        unit = 'kW';
      } else if (sub === 5) {
        dataType = 'BOOLEAN';
        unit = null;
      } else {
        dataType = 'INT32';
        unit = 'pcs';
      }

      return {
        projectId,
        datasourceId,
        externalId,
        name: tagName,
        address,
        dataType,
        access: 'READ_WRITE',
        unit,
        config: {
          area,
          group: area,
          path: ['Live', area, tagName],
          protocol: 'OPC_UA',
          nodeClass: 'Variable',
          browseName: `1:${tagName}`,
          displayName: `Tag ${padIndex}`,
          index: i,
        },
      };
    },
  },
  {
    name: 'Project 10k Tags',
    code: 'PRJ-10K-TAGS',
    totalTags: 10000,
    description: 'Dự án kiểm thử hiệu năng với 10.000 tags OPC UA phân bổ 20 nhóm và bảng hiển thị thời gian thực',
    thumbnailUrl: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=320&auto=format&fit=crop&q=80',
    tagGenerator: (projectId, datasourceId, i) => generateLoadTag(projectId, datasourceId, i),
  },
  {
    name: 'Project 50k Tags',
    code: 'PRJ-50K-TAGS',
    totalTags: 50000,
    description: 'Dự án kiểm thử hiệu năng quy mô lớn với 50.000 tags OPC UA phân bổ 100 nhóm và bảng hiển thị thời gian thực',
    thumbnailUrl: 'https://images.unsplash.com/photo-1504917599217-d4dc5ebe6122?w=320&auto=format&fit=crop&q=80',
    tagGenerator: (projectId, datasourceId, i) => generateLoadTag(projectId, datasourceId, i),
  },
];

function generateLoadTag(projectId, datasourceId, i) {
  const padIndex = String(i).padStart(5, '0');
  const groupNum = Math.floor((i - 1) / LOAD_GROUP_SIZE) + 1;
  const groupName = `Group${String(groupNum).padStart(3, '0')}`;
  const tagName = `Tag${padIndex}`;
  const externalId = `ns=1;s=FineSimulator.Load.Tag${padIndex}`;
  const address = `ns=1;s=FineSimulator.Load.Tag${padIndex}`;

  let dataType = 'DOUBLE';
  let unit = null;
  let access = 'READ_WRITE';

  if (i <= 30000) {
    dataType = i % 2 === 0 ? 'DOUBLE' : 'FLOAT';
    const sub = i % 8;
    switch (sub) {
      case 0: unit = '°C'; break;
      case 1: unit = 'bar'; break;
      case 2: unit = 'm³/h'; break;
      case 3: unit = 'rpm'; break;
      case 4: unit = 'kW'; break;
      case 5: unit = '%'; break;
      case 6: unit = 'mm/s'; break;
      default: unit = 'Hz'; break;
    }
  } else if (i <= 40000) {
    dataType = 'INT32';
    const sub = i % 4;
    switch (sub) {
      case 0: unit = 'pcs'; break;
      case 1: unit = 'batches'; break;
      case 2: unit = 'cycles'; break;
      default: unit = null; break;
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

async function setupProject(cfg, admin, engineer, operator) {
  console.log(`\n======================================================`);
  console.log(`  BẮT ĐẦU THIẾT LẬP: ${cfg.name} (${cfg.totalTags.toLocaleString()} Tags)`);
  console.log(`======================================================`);

  // 1. Tìm hoặc tạo Project
  let project = await prisma.project.findFirst({
    where: {
      OR: [{ code: cfg.code }, { name: cfg.name }],
    },
  });

  if (!project) {
    project = await prisma.project.create({
      data: {
        name: cfg.name,
        code: cfg.code,
        description: cfg.description,
        thumbnailUrl: cfg.thumbnailUrl,
        screenWidth: 1920,
        screenHeight: 1080,
        ownerId: admin.id,
        status: 'RUNNING',
      },
    });
    console.log(`✓ Đã tạo Project mới: ${project.name} (${project.id}, Code: ${project.code})`);
  } else {
    project = await prisma.project.update({
      where: { id: project.id },
      data: {
        status: 'RUNNING',
        thumbnailUrl: cfg.thumbnailUrl,
        description: cfg.description,
      },
    });
    console.log(`✓ Tái sử dụng Project: ${project.name} (${project.id}, Code: ${project.code})`);
  }

  // Connection of this project (connections belong to one project).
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
  }
  // 2. Cấu hình ngôn ngữ dự án
  await prisma.projectLanguage.createMany({
    data: [
      { projectId: project.id, locale: 'vi', displayName: 'Tiếng Việt', isDefault: true },
      { projectId: project.id, locale: 'en', displayName: 'English', isDefault: false },
      { projectId: project.id, locale: 'zh-TW', displayName: '繁體中文', isDefault: false },
      { projectId: project.id, locale: 'zh-CN', displayName: '简体中文', isDefault: false },
    ],
    skipDuplicates: true,
  });

  // 3. Phân quyền thành viên
  const members = [{ projectId: project.id, userId: admin.id, permission: 'ADMIN' }];
  if (engineer && engineer.id !== admin.id) {
    members.push({ projectId: project.id, userId: engineer.id, permission: 'ADMIN' });
  }
  if (operator && operator.id !== admin.id) {
    members.push({ projectId: project.id, userId: operator.id, permission: 'VIEW' });
  }
  await prisma.projectMember.createMany({ data: members, skipDuplicates: true });

  // 4. Runtime roles
  await prisma.projectRuntimeRole.createMany({
    data: [
      { projectId: project.id, code: 'VIEWER', name: 'Viewer', canWrite: false, sortOrder: 10 },
      { projectId: project.id, code: 'OPERATOR', name: 'Operator', canWrite: true, sortOrder: 20 },
      { projectId: project.id, code: 'SUPERVISOR', name: 'Supervisor', canWrite: true, sortOrder: 30 },
    ],
    skipDuplicates: true,
  });

  // 5. Sinh và chèn Tags nếu chưa đủ
  const currentCount = await prisma.tag.count({ where: { projectId: project.id } });
  console.log(`Số tag hiện có: ${currentCount.toLocaleString()} / ${cfg.totalTags.toLocaleString()}`);

  if (currentCount >= cfg.totalTags) {
    console.log(`✓ Project đã có đủ ${currentCount.toLocaleString()} tags.`);
  } else {
    const existingTags = await prisma.tag.findMany({
      where: { projectId: project.id },
      select: { externalId: true },
    });
    const existingSet = new Set(existingTags.map((t) => t.externalId));
    console.log(`Đang sinh ${(cfg.totalTags - existingSet.size).toLocaleString()} tags mới...`);

    let batch = [];
    let inserted = 0;
    const t0 = Date.now();

    for (let i = 1; i <= cfg.totalTags; i++) {
      const tagData = cfg.tagGenerator(project.id, datasource.id, i);
      if (existingSet.has(tagData.externalId)) continue;
      batch.push(tagData);

      if (batch.length >= BATCH_SIZE) {
        await prisma.tag.createMany({ data: batch, skipDuplicates: true });
        inserted += batch.length;
        console.log(`  -> Đã chèn ${inserted.toLocaleString()} / ${(cfg.totalTags - existingSet.size).toLocaleString()} tags`);
        batch = [];
      }
    }

    if (batch.length > 0) {
      await prisma.tag.createMany({ data: batch, skipDuplicates: true });
      inserted += batch.length;
    }
    console.log(`✓ Hoàn tất nạp tags cho ${cfg.name} trong ${((Date.now() - t0) / 1000).toFixed(2)}s.`);
  }

  // 6. Xoá giao diện cũ và thiết kế lại hoàn toàn bằng các widget chuẩn có sẵn của FINE Designer
  const rebuildCfg = PROJECTS_REBUILD.find((r) => r.code === cfg.code);
  if (rebuildCfg) {
    await redesignProject(cfg.code, rebuildCfg);
  }
}

async function main() {
  const startedAt = Date.now();
  console.log(`\n******************************************************`);
  console.log(`  BẮT ĐẦU TẠO 3 PROJECTS TEST HIỆU NĂNG CHO FINE DESIGNER`);
  console.log(`  1. Project 1k Tags  (1.000 tags)`);
  console.log(`  2. Project 10k Tags (10.000 tags)`);
  console.log(`  3. Project 50k Tags (50.000 tags)`);
  console.log(`******************************************************\n`);

  // Tìm admin
  const admin = await prisma.user.findFirst({
    where: { OR: [{ role: 'ADMIN' }, { username: 'admin' }] },
  });
  if (!admin) throw new Error('Không tìm thấy tài khoản admin.');

  const engineer = await prisma.user.findFirst({ where: { username: 'engineer' } });
  const operator = await prisma.user.findFirst({ where: { username: 'operator' } });


  for (const cfg of PROJECTS_CONFIG) {
    await setupProject(cfg, admin, engineer, operator);
  }

  const durationSec = ((Date.now() - startedAt) / 1000).toFixed(2);
  console.log(`\n======================================================`);
  console.log(`  TẤT CẢ 3 PROJECTS ĐÃ ĐƯỢC THIẾT LẬP THÀNH CÔNG! (${durationSec}s)`);
  console.log(`======================================================\n`);
}

main()
  .catch((err) => {
    console.error('Lỗi khi thiết lập các projects:', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
