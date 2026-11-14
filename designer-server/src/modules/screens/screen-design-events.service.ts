import { Injectable } from '@nestjs/common';
import { EventEmitter } from 'node:events';

/** A screen design was stored by `ScreensService.saveDesign` (after commit). */
export interface ScreenDesignSavedEvent {
  screenId: string;
  designVersion: number;
  /** Locale whose texts the saved widgets contain. */
  locale: string;
  /** Collaboration peer id of the editor that saved, when it sent one. */
  clientId?: string;
  /** Saved by the AI designer or an MCP client, not by an editor. */
  source?: 'agent';
}

const SAVED = 'saved';

/**
 * In-process notifications about stored screen designs, used by the
 * collaboration socket to tell open editors that a newer version exists.
 */
@Injectable()
export class ScreenDesignEvents {
  private readonly emitter = new EventEmitter();

  constructor() {
    // One listener per process (the gateway); avoid the leak warning in tests.
    this.emitter.setMaxListeners(0);
  }

  emitSaved(event: ScreenDesignSavedEvent): void {
    this.emitter.emit(SAVED, event);
  }

  onSaved(listener: (event: ScreenDesignSavedEvent) => void): () => void {
    this.emitter.on(SAVED, listener);
    return () => this.emitter.off(SAVED, listener);
  }
}
