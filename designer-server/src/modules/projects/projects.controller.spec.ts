import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { ReleasesService } from '../hmi/releases.service';
import { ProjectArchiveService } from './project-archive.service';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';
import { RuntimePortService } from './runtime-port.service';

describe('ProjectsController - Runtime port & Publish', () => {
  let controller: ProjectsController;
  let service: { findOne: jest.Mock };
  let releases: { publish: jest.Mock };
  let runtimePorts: { allocate: jest.Mock; get: jest.Mock; set: jest.Mock };

  const user: AuthUser = {
    id: 'u-1',
    username: 'admin',
    role: 'ADMIN',
    sessionId: 's-1',
  };

  beforeEach(() => {
    service = {
      findOne: jest.fn().mockResolvedValue({
        id: 'p-1',
        name: 'Project 1',
        runtimePort: 9001,
      }),
    };
    releases = {
      publish: jest.fn().mockResolvedValue({ id: 'rel-1', version: '1.0.0' }),
    };
    runtimePorts = {
      allocate: jest.fn().mockResolvedValue(9001),
      get: jest.fn().mockResolvedValue({ runtimePort: 9001, first: 9001, last: 9050 }),
      set: jest.fn().mockResolvedValue({ runtimePort: 9005, first: 9001, last: 9050 }),
    };

    controller = new ProjectsController(
      service as unknown as ProjectsService,
      releases as unknown as ReleasesService,
      runtimePorts as unknown as RuntimePortService,
      {} as unknown as ProjectArchiveService,
    );
  });

  describe('publish', () => {
    it('calls releases.publish, allocates runtime port, and returns updated project', async () => {
      const res = await controller.publish('p-1', { note: 'Initial release' }, user);
      expect(releases.publish).toHaveBeenCalledWith('p-1', user, { note: 'Initial release' });
      expect(runtimePorts.allocate).toHaveBeenCalledWith('p-1');
      expect(service.findOne).toHaveBeenCalledWith('p-1', user);
      expect(res).toEqual({
        id: 'p-1',
        name: 'Project 1',
        runtimePort: 9001,
        release: { id: 'rel-1', version: '1.0.0' },
      });
    });

    it('does not fail publish if runtime port allocation throws', async () => {
      runtimePorts.allocate.mockRejectedValue(new Error('Allocation failed'));
      const res = await controller.publish('p-1', { note: 'Release' }, user);
      expect(releases.publish).toHaveBeenCalled();
      expect(res.release).toBeDefined();
    });
  });

  describe('runtime-port endpoints', () => {
    it('getRuntimePort delegates to runtimePorts.get', async () => {
      const res = await controller.getRuntimePort('p-1');
      expect(runtimePorts.get).toHaveBeenCalledWith('p-1');
      expect(res).toEqual({ runtimePort: 9001, first: 9001, last: 9050 });
    });

    it('setRuntimePort delegates to runtimePorts.set', async () => {
      const res = await controller.setRuntimePort('p-1', { port: 9005 });
      expect(runtimePorts.set).toHaveBeenCalledWith('p-1', 9005);
      expect(res).toEqual({ runtimePort: 9005, first: 9001, last: 9050 });
    });
  });
});
