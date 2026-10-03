import { Injectable } from '@nestjs/common';

/** Wakes the release build worker when a release is queued (the worker also polls). */
@Injectable()
export class ReleaseBuildSignal {
  private readonly listeners = new Set<() => void>();

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    for (const listener of this.listeners) listener();
  }
}
