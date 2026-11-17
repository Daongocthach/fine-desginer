import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/**
 * Rate limits a public runtime route per client IP and project. A plant PC often runs several
 * project runtimes at once (SCADA Monitor keeps each opened project loaded in its tabs), all
 * polling their APIs; one budget per IP would let one project starve the others.
 */
@Injectable()
export class RuntimeProjectThrottlerGuard extends ThrottlerGuard {
  protected getTracker(request: {
    ip?: string;
    params?: Record<string, string | undefined>;
  }): Promise<string> {
    const project = request.params?.projectId ?? 'none';
    return Promise.resolve(`ip:${request.ip ?? 'unknown'}:project:${project}`);
  }
}
