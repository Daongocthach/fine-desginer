import type { PrismaService } from '../../../database/prisma.service';
import type { SaveScreenDesignDto } from '../../screens/dto/save-screen-design.dto';
import type { AgentDraft, DraftScreen } from './agent-draft';
import type { AgentDatabase } from './data-table';
import type { AgentTranslator } from './glossary';
import type { ModelGenerator } from './model-generate-tools';
import type { ModelJointsLookup } from './model-joint-tools';
import type { ModelLibrary } from './model-layout-tools';
import type { ModelPartsLookup } from './model-part-tools';
import type { ToolArgs } from './tool-args';

export type AgentToolKind = 'read' | 'propose';

export interface BrowsedNode {
  nodeId: string;
  browseName: string;
  displayName: string;
  nodeClass: string;
  dataType: string | null;
  writable: boolean;
  hasChildren: boolean;
  path: string[];
}

export interface AgentToolContext {
  prisma: PrismaService;
  draft: AgentDraft;
  selection: string[];
  /** OPC UA browsing; absent when the datasource module is unavailable. */
  browse?: (
    datasourceId: string,
    nodeId?: string,
  ) => Promise<{ nodes: BrowsedNode[] }>;
  /** Project database schema and queries; absent when the module is unavailable. */
  database?: AgentDatabase;
  /** AI translation of glossary texts; absent when localization is unavailable. */
  translate?: AgentTranslator;
  /** Cache shared by the tools of one request. */
  cache: Map<string, unknown>;
  /**
   * Chat mode: tags are bound only where the user names them (bind_tags,
   * set_chart_series); guessed bindings and tag management are off.
   */
  explicitTags?: boolean;
  /** Part trees of project 3D models; absent when the model module is unavailable. */
  modelParts?: ModelPartsLookup;
  /** Joints between parts of project 3D models; absent when the model module is unavailable. */
  modelJoints?: ModelJointsLookup;
  /** Project 3D models by name, with their size; absent when the model module is unavailable. */
  modelLibrary?: ModelLibrary;
  /** Saves generated equipment models; absent when the model module is unavailable. */
  generateModel?: ModelGenerator;
  /** Stored document of another screen of the project, for open_screen. */
  loadScreen?: (
    screenId: string,
  ) => Promise<{ screen: DraftScreen; base: SaveScreenDesignDto }>;
}

export interface AgentTool {
  name: string;
  kind: AgentToolKind;
  /** One line for the model and the help text. */
  description: string;
  /** Argument signature shown to the model. */
  args: string;
  run(args: ToolArgs, context: AgentToolContext): Promise<unknown>;
}
