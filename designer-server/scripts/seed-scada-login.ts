/* One-off: builds the SCADA_SYSTEM "Login" screen. Run: npx tsx scripts/seed-scada-login.ts */
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaService } from '../src/database/prisma.service';
import { convertLegacyScreen } from '../src/hmi-core';
import { AssetsService } from '../src/modules/hmi/assets.service';
import { ComponentLibraryService } from '../src/modules/hmi/component-library.service';
import { DocumentsService } from '../src/modules/hmi/documents.service';

// SCADA_SYSTEM project (the id given in the brief was its screen id).
const PROJECT_ID = 'f4dc8e24-bb33-4301-9db8-94c955973410';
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
  config: Cfg;
}

const text = (
  name: string,
  y: number,
  height: number,
  content: string,
  style: Cfg,
): Spec => ({
  name,
  type: 'TEXT',
  x: 756,
  y,
  width: name === 'eyebrow' ? 260 : 408,
  height,
  config: {
    text: content,
    fontFamily: FONT,
    align: 'left',
    verticalAlign: 'top',
    wrap: false,
    ...style,
  },
});

const input = (name: string, y: number): Spec => ({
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
  },
});

const label = (name: string, y: number, content: string): Spec =>
  text(name, y, 14, content, {
    fontSize: 12,
    fontWeight: 900,
    color: '#abc0cf',
  });

function specs(logoAssetId: string): Spec[] {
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
    input('usernameInput', 555),
    label('passwordLabel', 615, 'PASSWORD'),
    input('passwordInput', 636),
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

async function main() {
  const prisma = new PrismaClient();
  const service = prisma as unknown as PrismaService;
  const docs = new DocumentsService(service, new ComponentLibraryService(service));
  const assets = new AssetsService(service, new ConfigService());

  const project = await prisma.project.findUniqueOrThrow({
    where: { id: PROJECT_ID },
    include: { screens: { orderBy: { createdAt: 'asc' } } },
  });
  const screen = project.screens[0];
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

  const logoId = await ensureLogo(prisma, assets);
  const widgets = specs(logoId).map((spec, index) => ({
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
    visible: true,
    locked: spec.locked ?? false,
    config: spec.config,
    bindings: [],
    actions: [],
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
  const baseRevision = (
    await prisma.screenDocumentRow.findUnique({ where: { screenId: screen.id } })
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
