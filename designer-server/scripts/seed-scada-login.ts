/* One-off: builds the SCADA_SYSTEM "Login" screen. Run: npx tsx scripts/seed-scada-login.ts */
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { PrismaService } from '../src/database/prisma.service';
import { convertLegacyScreen } from '../src/hmi-core';
import {
  INTERNAL_DATASOURCE_EXTERNAL_ID,
  INTERNAL_DATASOURCE_NAME,
  INTERNAL_TYPE,
  variableNameKey,
} from '../src/modules/datasources/internal/internal-variable';
import { AssetsService } from '../src/modules/hmi/assets.service';
import { ComponentLibraryService } from '../src/modules/hmi/component-library.service';
import { DocumentsService } from '../src/modules/hmi/documents.service';
import { hashRuntimePassword } from '../src/modules/runtime/runtime-password.utils';

// SCADA_SYSTEM project
const PROJECT_ID = 'f4dc8e24-bb33-4301-9db8-94c955973410';
const LOGIN_SCREEN_ID = '62ff5a3d-6526-4654-81cb-d473af8cd675';
const W = 1920;
const H = 1080;
const BACKGROUND = '#081015';
const FONT = '"Segoe UI", Arial, sans-serif';
const LOGO_NAME = 'finepro-logo.png';

type Cfg = Record<string, unknown>;
interface Spec {
  name: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  locked?: boolean;
  visible?: boolean;
  config: Cfg;
  bindings?: Array<{ property: string; tagId: string; bindingType: string }>;
  actions?: Array<{
    id: string;
    event: string;
    action?: string;
    target: string | null;
    config: Cfg;
  }>;
}

const text = (name: string, y: number, height: number, content: string, style: Cfg): Spec => ({
  name,
  type: 'TEXT',
  x: 756,
  y,
  width: name === 'eyebrow' ? 260 : 408,
  height,
  config: { text: content, fontFamily: FONT, align: 'left', verticalAlign: 'top', wrap: false, ...style },
});

const input = (name: string, y: number, extraConfig: Cfg = {}): Spec => ({
  name,
  type: 'INPUT',
  x: 756,
  y,
  width: 408,
  height: 46,
  config: {
    placeholder: '',
    background: '#081721',
    borderColor: '#2a3d4d',
    radius: 7,
    textColor: '#ffffff',
    fontSize: 16,
    fontWeight: 800,
    padding: 13,
    fontFamily: FONT,
    ...extraConfig,
  },
});

const label = (name: string, y: number, content: string): Spec =>
  text(name, y, 14, content, { fontSize: 12, fontWeight: 900, color: '#abc0cf' });

function specs(
  logoAssetId: string,
  usernameTagId: string,
  passwordTagId: string,
  scriptAssetId: string,
): Spec[] {
  return [
    {
      name: 'bg',
      type: 'RECTANGLE',
      x: 0,
      y: 0,
      width: W,
      height: H,
      locked: true,
      config: {
        background:
          'linear-gradient(90deg, #081015 0%, #0a141c 42%, #10283a 100%)',
        fill: 'transparent',
        stroke: 'transparent',
        borderWidth: 0,
      },
    },
    {
      name: 'loginPanel',
      type: 'RECTANGLE',
      x: 725,
      y: 272,
      width: 470,
      height: 535,
      config: {
        fill: '#111e29',
        stroke: '#284154',
        radius: 8,
        shadowSize: 'lg',
      },
    },
    {
      name: 'logo',
      type: 'IMAGE',
      x: 756,
      y: 303,
      width: 270,
      height: 66,
      config: {
        src: `/uploads/projects/${PROJECT_ID}/assets/${logoAssetId}.webp`,
        objectFit: 'contain',
        objectPosition: 'left',
        alt: 'FINEPRO company logo',
      },
    },
    text('eyebrow', 403, 14, 'SECURE OPERATOR ACCESS', {
      fontSize: 11,
      fontWeight: 900,
      letterSpacing: 1.5,
      color: '#9fc5dd',
    }),
    text('title', 423, 38, 'Sign in to SCADA', {
      fontSize: 32,
      fontWeight: 700,
      color: '#eef4f8',
    }),
    text(
      'subtitle',
      466,
      47,
      'Authenticated access for plant, workshop, and project-level monitoring.',
      {
        fontSize: 15,
        lineHeight: 1.55,
        color: '#a8bbc8',
        wrap: true,
      },
    ),
    label('usernameLabel', 534, 'USERNAME'),
    {
      ...input('usernameInput', 555),
      bindings: [
        {
          property: 'value',
          tagId: usernameTagId,
          bindingType: 'TWO_WAY',
        },
      ],
    },
    label('passwordLabel', 615, 'PASSWORD'),
    {
      ...input('passwordInput', 636, { inputType: 'password' }),
      bindings: [
        {
          property: 'value',
          tagId: passwordTagId,
          bindingType: 'TWO_WAY',
        },
      ],
    },
    {
      name: 'rememberCheckbox',
      type: 'CHECKBOX',
      x: 756,
      y: 696,
      width: 408,
      height: 17,
      config: {
        label: 'Keep me signed in on this device',
        labelColor: '#aebfca',
        checkedColor: '#35a2ba',
        uncheckedColor: '#ffffff',
        value: false,
      },
    },
    {
      name: 'signInButton',
      type: 'BUTTON',
      x: 756,
      y: 727,
      width: 408,
      height: 48,
      config: {
        text: 'Sign In',
        icon: 'shield-check',
        background: '#123426',
        borderColor: '#286243',
        textColor: '#7dedb1',
        fontSize: 13,
        fontWeight: 900,
        fontFamily: FONT,
        radius: 7,
        align: 'center',
      },
      actions: [
        {
          id: randomUUID(),
          event: 'click',
          action: 'RUN_SCRIPT',
          target: null,
          config: {
            assetId: scriptAssetId,
            function: 'login',
          },
        },
      ],
    },
    {
      name: 'errorText',
      type: 'TEXT',
      x: 756,
      y: 782,
      width: 408,
      height: 18,
      visible: false,
      config: {
        text: 'Sai tài khoản hoặc mật khẩu',
        fontFamily: FONT,
        fontSize: 12,
        fontWeight: 600,
        color: '#ef4444',
        align: 'center',
        verticalAlign: 'middle',
        wrap: false,
      },
    },
  ];
}

async function ensureLogo(
  prisma: PrismaClient,
  assets: AssetsService,
): Promise<string> {
  const existing = await prisma.projectAsset.findFirst({
    where: { projectId: PROJECT_ID, name: LOGO_NAME },
    orderBy: { createdAt: 'asc' },
  });
  if (existing) return existing.id;
  const user = await prisma.user.findFirst({ orderBy: { createdAt: 'asc' } });
  const buffer = readFileSync(
    resolve(__dirname, '../../docs/scada-system/logo.png'),
  );
  const asset = await assets.upload(
    PROJECT_ID,
    { buffer, originalname: LOGO_NAME } as Express.Multer.File,
    user?.id as string,
  );
  return asset.id;
}

async function ensureInternalVariable(
  prisma: PrismaClient,
  projectId: string,
  name: string,
) {
  const existing = await prisma.tag.findFirst({
    where: {
      projectId,
      name,
      datasource: { type: INTERNAL_TYPE },
    },
  });
  if (existing) return existing;

  let ds = await prisma.datasource.findFirst({
    where: { projectId, type: INTERNAL_TYPE },
  });
  if (!ds) {
    ds = await prisma.datasource.create({
      data: {
        projectId,
        type: INTERNAL_TYPE,
        name: INTERNAL_DATASOURCE_NAME,
        externalId: INTERNAL_DATASOURCE_EXTERNAL_ID,
        config: {},
      },
    });
  }

  return prisma.tag.create({
    data: {
      projectId,
      datasourceId: ds.id,
      externalId: variableNameKey(name),
      name,
      address: name,
      dataType: 'STRING',
      access: 'READ_WRITE',
      config: {},
    },
  });
}

async function ensureLoginScript(
  prisma: PrismaClient,
  projectId: string,
): Promise<string> {
  const SCRIPT_NAME = 'login.js';
  const SCRIPT_SOURCE = `export async function login(ctx) {
  const username = await ctx.getVar('login_username');
  const password = await ctx.getVar('login_password');
  const user = await ctx.login(username, password);
  if (user) {
    ctx.widget('errorText').hide();
    await ctx.setVar('login_password', '');
    await ctx.setVar('current_user', user.displayName || user.username);
    ctx.navigate('Workshop 9');
  } else {
    ctx.widget('errorText').show();
  }
}
`;
  const existing = await prisma.projectCodeAsset.findFirst({
    where: { projectId, name: SCRIPT_NAME },
  });
  if (existing) {
    await prisma.projectCodeAsset.update({
      where: { id: existing.id },
      data: { source: SCRIPT_SOURCE },
    });
    return existing.id;
  }
  const created = await prisma.projectCodeAsset.create({
    data: {
      projectId,
      kind: 'SCRIPT',
      name: SCRIPT_NAME,
      source: SCRIPT_SOURCE,
    },
  });
  return created.id;
}

function ensureUsersTableAndAdmin(projectId: string) {
  const rootDir = process.env.RUNTIME_DATA_DIR || 'storage/runtime';
  const runtimeDir = isAbsolute(rootDir)
    ? resolve(rootDir)
    : resolve(__dirname, '..', rootDir);
  const projectRuntimeDir = join(runtimeDir, projectId.toLowerCase());
  const dbPath = join(projectRuntimeDir, 'runtime.db');
  mkdirSync(projectRuntimeDir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(dbPath);
  try {
    db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        username      TEXT PRIMARY KEY,
        password_hash TEXT NOT NULL,
        display_name  TEXT,
        role          TEXT,
        active        INTEGER NOT NULL DEFAULT 1
      );
    `);
    const existing = db
      .prepare('SELECT username FROM users WHERE username = ?')
      .get('admin');
    if (!existing) {
      const password = process.env.SCADA_ADMIN_PASSWORD || 'admin123';
      const hash = hashRuntimePassword(password);
      db.prepare(
        'INSERT INTO users (username, password_hash, display_name, role, active) VALUES (?, ?, ?, ?, 1)',
      ).run('admin', hash, 'System Administrator', 'SUPER_ADMIN');
    }
  } finally {
    db.close();
  }
}

async function main() {
  const prisma = new PrismaClient();
  const service = prisma as unknown as PrismaService;
  const docs = new DocumentsService(
    service,
    new ComponentLibraryService(service),
  );
  const assets = new AssetsService(service, new ConfigService());

  const project = await prisma.project.findUniqueOrThrow({
    where: { id: PROJECT_ID },
    include: { screens: { orderBy: { createdAt: 'asc' } } },
  });
  const screen =
    project.screens.find((s) => s.id === LOGIN_SCREEN_ID) ??
    project.screens.find((s) => s.name === 'Login') ??
    project.screens[0];
  if (!screen) throw new Error('Project has no screen');

  await prisma.project.update({
    where: { id: PROJECT_ID },
    data: { screenWidth: W, screenHeight: H },
  });
  await prisma.screen.updateMany({
    where: { projectId: PROJECT_ID, id: { not: screen.id } },
    data: { isStartup: false },
  });
  await prisma.screen.update({
    where: { id: screen.id },
    data: {
      name: 'Login',
      width: W,
      height: H,
      isStartup: true,
      background: BACKGROUND,
    },
  });

  const usernameVar = await ensureInternalVariable(
    prisma,
    PROJECT_ID,
    'login_username',
  );
  const passwordVar = await ensureInternalVariable(
    prisma,
    PROJECT_ID,
    'login_password',
  );
  await ensureInternalVariable(prisma, PROJECT_ID, 'current_user');
  const loginScriptId = await ensureLoginScript(prisma, PROJECT_ID);
  ensureUsersTableAndAdmin(PROJECT_ID);

  const logoId = await ensureLogo(prisma, assets);
  const widgets = specs(
    logoId,
    usernameVar.id,
    passwordVar.id,
    loginScriptId,
  ).map((spec, index) => ({
    id: randomUUID(),
    type: spec.type,
    name: spec.name,
    parentWidgetId: null,
    x: spec.x,
    y: spec.y,
    width: spec.width,
    height: spec.height,
    rotation: 0,
    zIndex: index,
    visible: spec.visible ?? true,
    locked: spec.locked ?? false,
    config: spec.config,
    bindings: spec.bindings ?? [],
    actions: spec.actions ?? [],
  }));

  const loaded = await docs.load(screen.id);
  const { document } = convertLegacyScreen(
    { id: screen.id, width: W, height: H, background: BACKGROUND },
    widgets as never,
  );
  const previousRoot = loaded.document.rootId;
  if (previousRoot && document.rootId !== previousRoot) {
    const root = document.nodes[document.rootId];
    delete document.nodes[document.rootId];
    document.rootId = previousRoot;
    document.nodes[previousRoot] = { ...root, id: previousRoot };
  }
  const baseRevision =
    (
      await prisma.screenDocumentRow.findUnique({
        where: { screenId: screen.id },
      })
    )?.revision ?? 0;
  const result = await docs.save(screen.id, baseRevision, document, undefined);
  console.log(
    JSON.stringify({ screenId: screen.id, logoAssetId: logoId, ...result }),
  );
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
