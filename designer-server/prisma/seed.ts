import { PrismaClient, ProjectStatus, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
const prisma = new PrismaClient();
async function main() {
  const adminPasswordHash = await bcrypt.hash('Admin@123', 12);
  const admin = await prisma.user.upsert({
    where: { email: 'admin@finepro.com' },
    update: {
      displayName: 'FINE Administrator',
      role: Role.ADMIN,
      passwordHash: adminPasswordHash,
    },
    create: {
      username: 'admin',
      email: 'admin@finepro.com',
      displayName: 'FINE Administrator',
      role: Role.ADMIN,
      passwordHash: adminPasswordHash,
    },
  });
  const project = await prisma.project.upsert({
    where: { id: '10000000-0000-4000-8000-000000000001' },
    update: {
      status: ProjectStatus.ACTIVE,
    },
    create: {
      id: '10000000-0000-4000-8000-000000000001',
      name: 'Smart Factory Line',
      description: 'Sample industrial visualization project',
      ownerId: admin.id,
      status: ProjectStatus.ACTIVE,
    },
  });
  await prisma.projectMember.upsert({
    where: { projectId_userId: { projectId: project.id, userId: admin.id } },
    update: { permission: 'ADMIN' },
    create: { projectId: project.id, userId: admin.id, permission: 'ADMIN' },
  });
  const screens = [
    {
      id: '50000000-0000-4000-8000-000000000001',
      name: '001 - Tổng quan dây chuyền',
      description:
        'Màn hình tổng quan trạng thái và các chỉ số chính của dây chuyền.',
      type: 'PAGE',
      width: 1920,
      height: 1080,
      isStartup: true,
      background: '#0B1220',
      config: {
        folder: 'Main',
        status: 'ACTIVE',
        showInNavigation: true,
        requireAuth: true,
        customId: 'SCR-001',
        resolutionName: '1920 x 1080 (Full HD)',
        createdBy: 'FINE Administrator',
        lastUpdatedBy: 'FINE Administrator',
      },
    },
    {
      id: '50000000-0000-4000-8000-000000000002',
      name: '002 - Quy trình sản xuất',
      description: 'Sơ đồ vận hành và giám sát thiết bị theo thời gian thực.',
      type: 'PAGE',
      width: 1920,
      height: 1080,
      isStartup: false,
      background: '#0B1220',
      config: {
        folder: 'Main',
        status: 'ACTIVE',
        showInNavigation: true,
        requireAuth: true,
        customId: 'SCR-002',
        resolutionName: '1920 x 1080 (Full HD)',
        createdBy: 'FINE Administrator',
        lastUpdatedBy: 'FINE Administrator',
      },
    },
    {
      id: '50000000-0000-4000-8000-000000000003',
      name: '003 - Cảnh báo',
      description:
        'Danh sách cảnh báo đang hoạt động và lịch sử xác nhận cảnh báo.',
      type: 'PAGE',
      width: 1366,
      height: 768,
      isStartup: false,
      background: '#0B1220',
      config: {
        folder: 'System',
        status: 'WARNING',
        showInNavigation: true,
        requireAuth: true,
        customId: 'SCR-003',
        resolutionName: '1366 x 768 (HD)',
        createdBy: 'FINE Administrator',
        lastUpdatedBy: 'FINE Administrator',
      },
    },
    {
      id: '50000000-0000-4000-8000-000000000004',
      name: 'Chi tiết động cơ',
      description:
        'Popup hiển thị trạng thái, thông số và lệnh điều khiển động cơ.',
      type: 'POPUP',
      width: 960,
      height: 540,
      isStartup: false,
      background: '#0B1220',
      config: {
        folder: 'Popups',
        status: 'ACTIVE',
        showInNavigation: false,
        requireAuth: true,
        customId: 'SCR-004',
        resolutionName: '960 x 540 (Popup)',
        createdBy: 'FINE Administrator',
        lastUpdatedBy: 'FINE Administrator',
      },
    },
  ] as const;
  await prisma.screen.updateMany({
    where: { projectId: project.id, isStartup: true },
    data: { isStartup: false },
  });
  for (const screen of screens) {
    await prisma.screen.upsert({
      where: { id: screen.id },
      update: {
        projectId: project.id,
        name: screen.name,
        description: screen.description,
        type: screen.type,
        width: screen.width,
        height: screen.height,
        isStartup: screen.isStartup,
        background: screen.background,
        config: screen.config,
      },
      create: { ...screen, projectId: project.id },
    });
  }
  const gateway = await prisma.gateway.upsert({
    where: { id: '20000000-0000-4000-8000-000000000001' },
    update: {},
    create: {
      id: '20000000-0000-4000-8000-000000000001',
      projectId: project.id,
      name: 'Main Gateway',
      baseUrl: 'http://192.168.1.50:8080',
    },
  });
  const datasource = await prisma.datasource.upsert({
    where: { id: '30000000-0000-4000-8000-000000000001' },
    update: {},
    create: {
      id: '30000000-0000-4000-8000-000000000001',
      gatewayId: gateway.id,
      externalId: 'plc-line-1',
      name: 'PLC Line 1',
      type: 'MODBUS_TCP',
      config: { host: '192.168.1.10', port: 502 },
    },
  });
  await prisma.tag.upsert({
    where: { id: '40000000-0000-4000-8000-000000000001' },
    update: {},
    create: {
      id: '40000000-0000-4000-8000-000000000001',
      datasourceId: datasource.id,
      externalId: 'line-speed',
      name: 'Line Speed',
      address: 'HR:100',
      dataType: 'FLOAT',
      access: 'READ',
      unit: 'm/min',
      config: {},
    },
  });
  console.log(
    `Seeded admin ${admin.email}, project ${project.name}, and ${screens.length} screens`,
  );
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
