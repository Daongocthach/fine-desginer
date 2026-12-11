import { migrateRetiredEquipment } from '../../../hmi-core/retired-equipment';
import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  SaveScreenDesignDto,
  ScreenDesignWidgetDto,
} from '../../screens/dto/save-screen-design.dto';
import type { AgentDesignOperationDto } from '../dto/agent-design-operation.dto';
import { applyDesignOperations } from './design-operations';
import { relayoutAndFit } from './fit-layout';
import { textValueTemplate } from './text-value-template';

/** Tag changes of a proposal. CREATE_TAG ids are placeholders until applied. */
export type AgentTagOperation =
  | {
      type: 'CREATE_TAG';
      tagId: string;
      tag: {
        datasourceId: string;
        name: string;
        address: string;
        dataType: string;
        access?: 'READ' | 'WRITE' | 'READ_WRITE';
        unit?: string;
        metadata?: Record<string, unknown>;
      };
    }
  | {
      type: 'UPDATE_TAG';
      tagId: string;
      /** Current name, for review. */
      name?: string;
      patch: {
        name?: string;
        unit?: string;
        dataType?: string;
        metadata?: Record<string, unknown>;
      };
    }
  | { type: 'DELETE_TAG'; tagId: string; name?: string };

/** Screens a proposal adds to the project; `screenId` is a placeholder until applied. */
export interface AgentScreenOperation {
  type: 'CREATE_SCREEN';
  screenId: string;
  name: string;
  screenType?: 'PAGE' | 'POPUP';
}

/**
 * Glossary change of a proposal: a new term or texts for empty languages of
 * an existing one (texts already in the glossary are never overwritten).
 */
export interface AgentGlossaryOperation {
  key: string;
  texts: Record<string, string>;
  /** The term does not exist yet. */
  isNew: boolean;
}

/** Screen the draft tools edit. A pending screen is created when the proposal is applied. */
export interface DraftScreen {
  id: string;
  projectId: string;
  width: number;
  height: number;
  name?: string;
  pending?: boolean;
  /** Stored design version when the screen was loaded. */
  designVersion?: number;
}

/** Draft of one screen of the request. */
export interface DraftScreenState {
  base: SaveScreenDesignDto;
  document: SaveScreenDesignDto;
  screen: DraftScreen;
}

export interface DraftTag {
  id: string;
  name: string;
  address: string;
  dataType: string;
  access: string;
  unit: string | null;
  config: unknown;
  datasourceId?: string;
}

/**
 * Working copy of the screen documents and of project tag changes that the
 * agent tools edit during one request. The tools edit one screen at a time:
 * the request's own screen first, others after `openScreen`. Nothing is
 * stored until the user applies the resulting proposal.
 */
export class AgentDraft {
  base: SaveScreenDesignDto;
  document: SaveScreenDesignDto;
  /** Screen the request was sent from; the proposal's main operations change it. */
  readonly primaryScreenId: string;
  /** Drafts of the opened screens other than the one being edited. */
  private readonly parked = new Map<string, DraftScreenState>();
  readonly tagOperations: AgentTagOperation[] = [];
  /** Screens the request creates; actions can target them before they exist. */
  readonly screenOperations: AgentScreenOperation[] = [];
  /** Glossary terms the request adds or completes (`{t.key}` texts). */
  readonly glossaryOperations: AgentGlossaryOperation[] = [];
  /** Tags the request creates; tools can bind them before they exist. */
  readonly pendingTags = new Map<string, DraftTag>();
  readonly notes: string[] = [];

  constructor(
    base: SaveScreenDesignDto,
    public screen: DraftScreen,
  ) {
    this.primaryScreenId = screen.id;
    this.base = structuredClone(base);
    this.document = structuredClone(base);
    this.document.widgets = this.document.widgets.map(migrateRetiredEquipment);
  }

  /** The screen was opened by this request (its draft is kept). */
  hasScreen(id: string) {
    return id === this.screen.id || this.parked.has(id);
  }

  /**
   * Makes another screen the one the tools edit. The current draft is kept
   * for the proposal. `base` is the stored document of a screen not opened
   * yet (empty for a pending screen).
   */
  openScreen(screen: DraftScreen, base?: SaveScreenDesignDto) {
    if (screen.id === this.screen.id) return;
    const kept = this.parked.get(screen.id);
    if (!kept && !base)
      throw new BadRequestException(`Màn hình ${screen.id} chưa được tải.`);
    this.parked.set(this.screen.id, {
      base: this.base,
      document: this.document,
      screen: this.screen,
    });
    this.parked.delete(screen.id);
    if (kept) {
      ({
        base: this.base,
        document: this.document,
        screen: this.screen,
      } = kept);
      return;
    }
    this.base = structuredClone(base!);
    this.document = structuredClone(base!);
    this.document.widgets = this.document.widgets.map(migrateRetiredEquipment);
    this.screen = screen;
  }

  /** Back to the request's own screen. */
  focusPrimary() {
    const primary = this.parked.get(this.primaryScreenId);
    if (primary) this.openScreen(primary.screen);
  }

  /** Drafts of every opened screen, the one being edited included. */
  screenStates(): DraftScreenState[] {
    return [
      { base: this.base, document: this.document, screen: this.screen },
      ...this.parked.values(),
    ];
  }

  /** Other screens the request changed (pending screens with widgets included). */
  otherScreenChanges(): DraftScreenState[] {
    return this.screenStates().filter(
      (state) =>
        state.screen.id !== this.primaryScreenId &&
        JSON.stringify(state.base) !== JSON.stringify(state.document),
    );
  }

  get widgets() {
    return this.document.widgets;
  }

  /** Finds a widget by id, or by its name when exactly one widget has it. */
  widget(id: string): ScreenDesignWidgetDto {
    const found =
      this.document.widgets.find((item) => item.id === id) ??
      this.widgetByName(id);
    if (found.locked)
      throw new BadRequestException(`Widget "${found.name}" đang khóa.`);
    return found;
  }

  private widgetByName(name: string): ScreenDesignWidgetDto {
    const key = name.trim().toLowerCase();
    const named = this.document.widgets.filter(
      (item) => item.name?.trim().toLowerCase() === key,
    );
    if (named.length === 1) return named[0];
    if (named.length > 1)
      throw new BadRequestException(
        `Có ${named.length} widget tên "${name}": ${named
          .slice(0, 10)
          .map((item) => item.id)
          .join(', ')}. Dùng id.`,
      );
    throw new BadRequestException(
      `Widget not found: ${name}. Dùng id từ get_screen_summary hoặc read_widgets.`,
    );
  }

  /**
   * Lays out the auto layout containers after an edit, as the editor does,
   * and keeps the widgets this request added or changed inside their parent
   * and the screen.
   */
  relayout() {
    return relayoutAndFit(
      this.document.widgets,
      this.screen,
      this.changedWidgetIds(),
    );
  }

  /** Unlocked widgets this request added or changed. */
  changedWidgetIds(): Set<string> {
    const base = new Map(
      this.base.widgets.map((item) => [item.id, JSON.stringify(item)]),
    );
    return new Set(
      this.document.widgets
        .filter(
          (item) => !item.locked && base.get(item.id) !== JSON.stringify(item),
        )
        .map((item) => item.id!),
    );
  }

  applyOperations(operations: AgentDesignOperationDto[]) {
    this.document = applyDesignOperations(this.document, operations);
    this.document.widgets = this.document.widgets.map(migrateRetiredEquipment);
  }

  addWidgets(widgets: ScreenDesignWidgetDto[]) {
    const ids: string[] = [];
    const maxZ = Math.max(
      0,
      ...this.document.widgets.map((item) => item.position?.zIndex ?? 0),
    );
    widgets.forEach((item, index) => {
      const copy = migrateRetiredEquipment(structuredClone(item));
      copy.id ??= randomUUID();
      if (this.document.widgets.some((existing) => existing.id === copy.id))
        throw new BadRequestException(`Duplicate widget ID: ${copy.id}`);
      copy.position = { zIndex: maxZ + 1 + index, ...copy.position };
      this.document.widgets.push(copy);
      ids.push(copy.id);
    });
    return ids;
  }

  removeWidgets(ids: string[]) {
    const removed = new Set(ids.map((id) => this.widget(id).id!));
    // Children go with their parent.
    let grew = true;
    while (grew) {
      grew = false;
      for (const item of this.document.widgets)
        if (
          item.parentWidgetId &&
          removed.has(item.parentWidgetId) &&
          !removed.has(item.id!)
        ) {
          removed.add(item.id!);
          grew = true;
        }
    }
    this.document.widgets = this.document.widgets.filter(
      (item) => !removed.has(item.id!),
    );
    return [...removed];
  }

  bind(
    widgetId: string,
    property: string,
    tagId: string,
    bindingType: 'READ' | 'WRITE' | 'TWO_WAY' = 'READ',
    config: Record<string, unknown> = {},
  ) {
    const target = this.widget(widgetId);
    // Current style: a TEXT reading is a text template, never a legacy `text` binding.
    if (
      target.type.toUpperCase() === 'TEXT' &&
      property === 'text' &&
      bindingType === 'READ'
    ) {
      target.config = {
        ...(target.config ?? {}),
        textTemplate: textValueTemplate(
          tagId,
          target.config?.text,
          config.rules,
          config.defaultResult,
          config.decimals,
        ),
      };
      target.bindings = (target.bindings ?? []).filter(
        (item) => item.property !== 'text',
      );
      return;
    }
    const bindings = (target.bindings ?? []).filter(
      (item) => item.property !== property,
    );
    bindings.push({ tagId, property, bindingType, config });
    target.bindings = bindings;
  }

  unbind(widgetId: string, property?: string) {
    const target = this.widget(widgetId);
    target.bindings = property
      ? (target.bindings ?? []).filter((item) => item.property !== property)
      : [];
  }

  /** Records a tag change; repeated updates of one tag are merged. */
  addTagOperation(operation: AgentTagOperation) {
    if (operation.type === 'UPDATE_TAG') {
      const pending = this.pendingTags.get(operation.tagId);
      const create = this.tagOperations.find(
        (item) => item.type === 'CREATE_TAG' && item.tagId === operation.tagId,
      );
      if (pending && create?.type === 'CREATE_TAG') {
        Object.assign(create.tag, operation.patch);
        Object.assign(pending, operation.patch);
        return;
      }
      const existing = this.tagOperations.find(
        (item) => item.type === 'UPDATE_TAG' && item.tagId === operation.tagId,
      );
      if (existing?.type === 'UPDATE_TAG') {
        Object.assign(existing.patch, operation.patch);
        return;
      }
    }
    if (operation.type === 'DELETE_TAG') {
      if (this.pendingTags.delete(operation.tagId)) {
        const index = this.tagOperations.findIndex(
          (item) => item.tagId === operation.tagId,
        );
        if (index >= 0) this.tagOperations.splice(index, 1);
        return;
      }
      for (let index = this.tagOperations.length - 1; index >= 0; index -= 1)
        if (this.tagOperations[index].tagId === operation.tagId)
          this.tagOperations.splice(index, 1);
    }
    if (operation.type === 'CREATE_TAG')
      this.pendingTags.set(operation.tagId, {
        id: operation.tagId,
        name: operation.tag.name,
        address: operation.tag.address,
        dataType: operation.tag.dataType,
        access: operation.tag.access ?? 'READ',
        unit: operation.tag.unit ?? null,
        config: operation.tag.metadata ?? {},
        datasourceId: operation.tag.datasourceId,
      });
    this.tagOperations.push(operation);
  }

  deletedTagIds() {
    return new Set(
      this.tagOperations
        .filter((item) => item.type === 'DELETE_TAG')
        .map((item) => item.tagId),
    );
  }

  hasChanges() {
    return (
      this.tagOperations.length > 0 ||
      this.screenOperations.length > 0 ||
      this.glossaryOperations.length > 0 ||
      this.screenStates().some(
        (state) =>
          JSON.stringify(state.base) !== JSON.stringify(state.document),
      )
    );
  }
}
