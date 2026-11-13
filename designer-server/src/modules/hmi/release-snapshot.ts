import { withoutRuntimeAuth } from '../../hmi-core/runtime-retired';
/** The immutable release snapshot and how ReleasesService.publish assembles it. */
import { Prisma } from '@prisma/client';
import {
  type ScreenDocument,
  type ComponentVersionRecord,
  popupInstanceRows,
  LegacyWidget,
  framePopupInstanceRows,
  convertLegacyScreen,
  collectReferences,
} from '../../hmi-core';
import { migrateRetiredEquipment } from '../../hmi-core/retired-equipment';
import { releaseCodeAssets } from './release-code-assets';
import {
  INTERNAL_TYPE,
  variableScope,
} from '../datasources/internal/internal-variable';

export interface ReleaseSnapshotV2 {
  format: 2;
  project: {
    id: string;
    name: string;
    screenWidth: number;
    screenHeight: number;
    /** Project screen theme and background (absent in releases published before them). */
    screenTheme?: string;
    screenBackground?: string | null;
    /** Uploaded runtime favicon; absent/null: the FinePro logo of the Runtime template. */
    runtimeFaviconUrl?: string | null;
    defaultScreenId: string;
  };
  screens: Array<{
    id: string;
    projectId: string;
    type: string;
    name: string;
    isStartup: boolean;
    width: number;
    height: number;
    background: string | null;
    config: Prisma.JsonValue;
  }>;
  documents: Record<string, ScreenDocument>;
  /** Exactly the component versions the documents reference (immutable copies). */
  components: Record<string, ComponentVersionRecord>;
  assets: Record<string, string>;
  writableTagIds: string[];
  /** Legacy runtime compatibility (widget rows per screen); not used by the document renderer. */
  widgetsByScreen: Record<string, unknown[]>;
  languages: unknown[];
  translations: unknown[];
  /** Project glossary (absent in releases published before it). */
  glossary?: unknown[];
  codeAssets: unknown[];
  /** Screen- and project-level event handlers (absent in releases published before them). */
  eventHandlers?: unknown[];
  /**
   * Session variables: tags whose value lives in each client, not on the
   * server. Runtime reads them from here (absent in releases published before them).
   */
  sessionVariables?: Array<{ id: string; name: string; dataType: string }>;
}

/** Release project with what publish loads for the snapshot. */
export type ReleaseProject = Prisma.ProjectGetPayload<{
  include: {
    screens: true;
    languages: true;
    codeAssets: true;
    eventHandlers: true;
  };
}>;

/**
 * Assembles the release snapshot (ReleasesService.publish): screens,
 * documents, components, legacy widget rows, translations, code and runtime
 * access. Tags written by parameterized popups are added to `writable`.
 */
export async function buildReleaseSnapshot(
  tx: Prisma.TransactionClient,
  input: {
    projectId: string;
    project: ReleaseProject;
    startup: ReleaseProject['screens'][number];
    documents: Record<string, ScreenDocument>;
    components: Record<string, ComponentVersionRecord>;
    assets: Record<string, string>;
    writable: Set<string>;
  },
) {
  const {
    projectId,
    project,
    startup,
    documents,
    components,
    assets,
    writable,
  } = input;
  const translations = await tx.widgetTranslation.findMany({
    where: { projectId },
  });
  const glossary = await tx.projectGlossaryTerm.findMany({
    where: { projectId },
    orderBy: [{ sortOrder: 'asc' }, { key: 'asc' }],
  });
  // Compatibility for the legacy runtime page, which renders widget rows.
  const widgetRows = await tx.widget.findMany({
    where: { screen: { projectId } },
    include: {
      definition: {
        select: { type: true, name: true, category: true, icon: true },
      },
      bindings: true,
      actions: true,
    },
    orderBy: [{ zIndex: 'asc' }, { createdAt: 'asc' }],
  });
  const widgetsByScreen: Record<string, unknown[]> = Object.fromEntries(
    project.screens.map((screen) => [screen.id, []]),
  );
  for (const row of widgetRows)
    widgetsByScreen[row.screenId]?.push(
      JSON.parse(
        JSON.stringify(
          migrateRetiredEquipment({
            ...row,
            config: (row.config ?? {}) as Record<string, unknown>,
          }),
        ),
      ),
    );
  // Parameterized popups write the tags their openers pass as well.
  for (const screen of project.screens) {
    const instances = popupInstanceRows(
      (widgetsByScreen[screen.id] ?? []) as LegacyWidget[],
    );
    if (!instances.length) continue;
    const { document } = convertLegacyScreen(
      {
        id: screen.id,
        width: screen.width || 1,
        height: screen.height || 1,
      },
      instances,
    );
    collectReferences(document.nodes).writableTagIds.forEach((id) =>
      writable.add(id),
    );
  }
  // …including popups of a master screen opened from the screens it frames.
  for (const [screenId, rows] of Object.entries(
    framePopupInstanceRows(
      project.screens,
      widgetsByScreen as Record<string, LegacyWidget[]>,
    ),
  )) {
    const screen = project.screens.find((item) => item.id === screenId);
    const { document } = convertLegacyScreen(
      {
        id: screenId,
        width: screen?.width || 1,
        height: screen?.height || 1,
      },
      rows,
    );
    collectReferences(document.nodes).writableTagIds.forEach((id) =>
      writable.add(id),
    );
  }
  const variables = await tx.tag.findMany({
    where: { projectId, datasource: { type: INTERNAL_TYPE } },
    select: { id: true, name: true, dataType: true, config: true },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
  const sessionVariables = variables
    .filter((variable) => variableScope(variable.config) === 'SESSION')
    .map(({ id, name, dataType }) => ({ id, name, dataType }));
  const latest = await tx.projectPublication.findFirst({
    where: { projectId },
    orderBy: { sequence: 'desc' },
    select: { sequence: true },
  });
  const sequence = (latest?.sequence ?? 0) + 1;
  const snapshot: ReleaseSnapshotV2 = {
    format: 2,
    project: {
      id: project.id,
      name: project.name,
      screenWidth: project.screenWidth,
      screenHeight: project.screenHeight,
      screenTheme: project.screenTheme,
      screenBackground: project.screenBackground,
      runtimeFaviconUrl: project.runtimeFaviconUrl,
      defaultScreenId: startup.id,
    },
    screens: project.screens.map((screen) => ({
      id: screen.id,
      // Runtime checks that screens and popups belong to the project and are of the right type.
      projectId: screen.projectId,
      type: screen.type,
      name: screen.name,
      isStartup: screen.isStartup,
      width: screen.width,
      height: screen.height,
      background: screen.background,
      config: screen.config,
    })),
    documents,
    components,
    assets,
    writableTagIds: [...writable].sort(),
    widgetsByScreen,
    languages: JSON.parse(JSON.stringify(project.languages)) as unknown[],
    translations: JSON.parse(JSON.stringify(translations)) as unknown[],
    glossary: glossary.map((term) => ({
      key: term.key,
      texts: term.texts,
    })) as unknown[],
    // Only the code the release runs: referenced scripts/HTML and the scripts they import.
    codeAssets: JSON.parse(
      JSON.stringify(
        releaseCodeAssets(
          project.codeAssets,
          widgetRows,
          project.eventHandlers,
        ),
      ),
    ) as unknown[],
    eventHandlers: JSON.parse(
      JSON.stringify(project.eventHandlers),
    ) as unknown[],
    sessionVariables,
  };
  return { sequence, snapshot: withoutRuntimeAuth(snapshot) };
}
