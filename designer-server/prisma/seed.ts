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
  console.log(`Seeded admin ${admin.email} and project ${project.name}`);
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
