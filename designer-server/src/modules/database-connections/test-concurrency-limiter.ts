import { Injectable } from '@nestjs/common';
import {
  MAX_CONCURRENT_TESTS,
  MAX_CONCURRENT_TESTS_PER_PROJECT,
} from './database-connections.constants';

@Injectable()
export class TestConcurrencyLimiter {
  private globalActive = 0;
  private readonly projectActive = new Map<string, number>();

  tryAcquire(projectId: string): (() => void) | null {
    if (this.globalActive >= MAX_CONCURRENT_TESTS) {
      return null;
    }
    const current = this.projectActive.get(projectId) ?? 0;
    if (current >= MAX_CONCURRENT_TESTS_PER_PROJECT) {
      return null;
    }

    this.globalActive++;
    this.projectActive.set(projectId, current + 1);

    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.globalActive = Math.max(0, this.globalActive - 1);
      const projCount = this.projectActive.get(projectId);
      if (projCount !== undefined) {
        if (projCount <= 1) {
          this.projectActive.delete(projectId);
        } else {
          this.projectActive.set(projectId, projCount - 1);
        }
      }
    };
  }

  activeCount(projectId?: string): number {
    if (projectId) {
      return this.projectActive.get(projectId) ?? 0;
    }
    return this.globalActive;
  }
}
