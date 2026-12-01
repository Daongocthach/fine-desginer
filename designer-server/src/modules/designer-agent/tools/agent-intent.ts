/**
 * Cheap keyword routing of a chat request to the tool groups it may need, so
 * the prompt lists only those (fewer tools = fewer wrong picks and tokens).
 * Groups are only ever hidden when nothing in the request, the screen or the
 * images points at them; a model may still call a hidden tool by name.
 */

export type AgentFeature =
  'build' | 'model3d' | 'translate' | 'database' | 'html' | 'webImport';

export interface AgentIntent {
  features: Set<AgentFeature>;
}

/** Tools hidden unless their feature is on; every other tool is always listed. */
export const FEATURE_TOOLS: Record<Exclude<AgentFeature, 'build'>, string[]> = {
  model3d: [
    'inspect_model_parts',
    'simulate_model_parts',
    'detect_model_joints',
    'set_part_joints',
    'layout_model_scene',
    'generate_equipment_model',
  ],
  translate: ['translate_screen'],
  database: [
    'list_database_connections',
    'read_database_schema',
    'set_data_table',
  ],
  html: ['get_html_design_guide'],
  webImport: ['import_web_design'],
};

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

const PATTERNS: Record<AgentFeature, RegExp> = {
  build:
    /\b(tao|dung|thiet ke|lam|ve|xay)\b.{0,40}\b(man hinh|giao dien|trang|dashboard|bo cuc|layout|bang dieu khien|tong quan|overview|scada|hmi)\b|\b(build|create|design|make)\b.{0,40}\b(screen|page|dashboard|layout|ui|overview)\b|\b(dashboard|bo cuc|layout|wireframe|dan y)\b|\b(lam lai|lam dep|dep hon|redesign|bo tri lai)\b/,
  model3d:
    /\b(3d|model_3d|mo hinh|robot|canh tay|khop|xi lanh|xylanh|cylinder|joint|arm|truc quay|mo phong chuyen dong|animation|glb|thiet bi 3d|model thiet bi)\b/,
  translate:
    /\b(dich|translate|ngon ngu|tieng anh|tieng viet|english|vietnamese|language|locale|glossary|tu dien)\b/,
  database:
    /\b(database|co so du lieu|csdl|sql|select|bang du lieu|data_table|data table|bang .{1,30} trong db|schema)\b/,
  html: /\b(html|css)\b/,
  webImport:
    /(https?:\/\/|\bwww\.|\b(import|nhap|lay) .{0,20}\b(web|website|trang web|url)\b)/,
};

export function classifyIntent(input: {
  prompt: string;
  history?: { role: string; content: string }[];
  hasImages?: boolean;
  widgetTypes?: Iterable<string>;
}): AgentIntent {
  // The latest user turns carry the topic; older ones may have switched.
  const recent = (input.history ?? [])
    .filter((message) => message.role === 'user')
    .slice(-2)
    .map((message) => message.content);
  const text = fold([...recent, input.prompt].join('\n'));
  const features = new Set<AgentFeature>();
  for (const [feature, pattern] of Object.entries(PATTERNS))
    if (pattern.test(text)) features.add(feature as AgentFeature);
  // Rebuilding a reference image is a build.
  if (input.hasImages) features.add('build');
  const types = new Set(
    [...(input.widgetTypes ?? [])].map((type) => type.toUpperCase()),
  );
  if (types.has('MODEL_3D')) features.add('model3d');
  if (types.has('DATA_TABLE')) features.add('database');
  if (types.has('HTML')) features.add('html');
  return { features };
}

/** Tool names hidden from the prompt for this intent. */
export function hiddenTools(intent: AgentIntent): Set<string> {
  const hidden = new Set<string>();
  for (const [feature, tools] of Object.entries(FEATURE_TOOLS))
    if (!intent.features.has(feature as AgentFeature))
      for (const tool of tools) hidden.add(tool);
  return hidden;
}

/** Every feature on: the full tool list (MCP, tests, unknown requests). */
export function allFeatures(): AgentIntent {
  return {
    features: new Set<AgentFeature>([
      'build',
      'model3d',
      'translate',
      'database',
      'html',
      'webImport',
    ]),
  };
}
