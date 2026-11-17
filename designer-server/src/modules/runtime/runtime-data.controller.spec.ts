import { RuntimeLoginService } from './runtime-login.service';
import { RuntimeSqlService } from './runtime-sql.service';
import { ConfigService } from '@nestjs/config';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PROJECT_ACCESS_KEY } from '../../common/decorators/project-access.decorator';
import { ProjectPermission } from '../../common/enums/project-permission.enum';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { RuntimeStoreService } from '../runtime-store/runtime-store.service';
import { RuntimeDataController } from './runtime-data.controller';
import { RuntimeDataService } from './runtime-data.service';
import { RuntimeDataEditService } from './runtime-data-edit.service';

const PROJECT = '10000000-0000-4000-8000-000000000001';
const USER: AuthUser = {
  id: PROJECT,
  username: 'designer',
  role: 'ADMIN',
  sessionId: PROJECT,
};

describe('runtime data HTTP contract', () => {
  it('requires project ADMIN at controller level, except previewLogin which requires VIEW', () => {
    expect(
      Reflect.getMetadata(PROJECT_ACCESS_KEY, RuntimeDataController),
    ).toEqual({ permission: ProjectPermission.ADMIN, resource: 'project' });
    expect(
      Reflect.getMetadata(
        PROJECT_ACCESS_KEY,
        RuntimeDataController.prototype.previewLogin,
      ),
    ).toEqual({ permission: ProjectPermission.VIEW, resource: 'project' });
    for (const method of [
      'schema',
      'executeSql',
      'createTable',
      'dropTable',
      'addColumn',
      'insertRow',
      'updateRow',
      'deleteRow',
      'info',
      'rows',
      'createBackup',
      'deleteBackup',
      'download',
    ] as const)
      expect(
        Reflect.getMetadata(
          PROJECT_ACCESS_KEY,
          RuntimeDataController.prototype[method],
        ),
      ).toBeUndefined();
  });

  it('returns a SQLite download with attachment and MIME type', async () => {
    const root = mkdtempSync(join(tmpdir(), 'runtime-http-'));
    const store = new RuntimeStoreService(
      new ConfigService({ RUNTIME_DATA_DIR: root }),
    );
    const controller = new RuntimeDataController(
      new RuntimeDataService(store),
      new RuntimeDataEditService(store),
      new RuntimeSqlService(store),
      {} as unknown as RuntimeLoginService,
          {} as never,
    );
    try {
      const backup = await controller.createBackup(PROJECT, USER);
      const file = await controller.download(PROJECT, backup.fileName, USER);
      expect(file.getHeaders()).toMatchObject({
        type: 'application/vnd.sqlite3',
        disposition: `attachment; filename="${backup.fileName}"`,
      });
      expect(file.getHeaders().length).toBeGreaterThan(0);
    } finally {
      await store.onApplicationShutdown();
      rmSync(root, { recursive: true, force: true });
    }
  });
});
