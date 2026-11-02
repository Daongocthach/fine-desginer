import { BadRequestException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { StartupScriptsService } from '../startup-scripts/startup-scripts.service';
import { ProjectStartupService } from './project-startup.service';

const SCRIPT = 'd0000000-0000-4000-8000-000000000001';

describe('ProjectStartupService', () => {
  const prisma = {
    project: { findUniqueOrThrow: jest.fn(), update: jest.fn() },
    projectCodeAsset: { findFirst: jest.fn() },
  };
  const startupScripts = { lastRun: jest.fn(), statusChanged: jest.fn() };
  const service = new ProjectStartupService(
    prisma as unknown as PrismaService,
    startupScripts as unknown as StartupScriptsService,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.project.findUniqueOrThrow.mockResolvedValue({
      status: 'STOPPED',
      startupScriptId: null,
      startupFunction: null,
    });
    prisma.projectCodeAsset.findFirst.mockResolvedValue({
      name: 'start.js',
      source: 'export async function onStart(ctx) {}',
    });
  });

  it('sets a function the script exports, and clears it with nulls', async () => {
    await service.update('p', { scriptId: SCRIPT, function: 'onStart' });
    expect(prisma.projectCodeAsset.findFirst).toHaveBeenCalledWith({
      where: { id: SCRIPT, projectId: 'p', kind: 'SCRIPT' },
      select: { name: true, source: true },
    });
    expect(prisma.project.update).toHaveBeenCalledWith({
      where: { id: 'p' },
      data: { startupScriptId: SCRIPT, startupFunction: 'onStart' },
    });
    await service.update('p', { scriptId: null, function: null });
    expect(prisma.project.update).toHaveBeenLastCalledWith({
      where: { id: 'p' },
      data: { startupScriptId: null, startupFunction: null },
    });
  });

  it('rejects missing functions, foreign scripts and half settings', async () => {
    await expect(
      service.update('p', { scriptId: SCRIPT, function: 'nope' }),
    ).rejects.toThrow('does not export a function "nope"');
    await expect(
      service.update('p', { scriptId: SCRIPT, function: null }),
    ).rejects.toThrow(BadRequestException);
    prisma.projectCodeAsset.findFirst.mockResolvedValue(null);
    await expect(
      service.update('p', { scriptId: SCRIPT, function: 'onStart' }),
    ).rejects.toThrow('script of this project');
    expect(prisma.project.update).not.toHaveBeenCalled();
  });

  it('runs again only while the project is running', async () => {
    await expect(service.runNow('p')).rejects.toThrow(ConflictException);
    prisma.project.findUniqueOrThrow.mockResolvedValue({
      status: 'RUNNING',
      startupScriptId: SCRIPT,
      startupFunction: 'onStart',
    });
    await service.runNow('p');
    expect(startupScripts.statusChanged).toHaveBeenCalledWith('p', 'RUNNING');
  });
});
