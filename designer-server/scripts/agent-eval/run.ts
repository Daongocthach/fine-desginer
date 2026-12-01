/**
 * Agent benchmark: npm run agent:eval -- [--only a,b] [--repeat n] [--concurrency n]
 * [--model m] [--project id] [--user name] [--out dir] [--compare oldDir [--with newDir]]
 */
import './env';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { randomUUID } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { AppModule } from '../../src/app.module';
import { PrismaService } from '../../src/database/prisma.service';
import { AgentGatewayService } from '../../src/modules/designer-agent/agent-gateway.service';
import { DesignerAgentService } from '../../src/modules/designer-agent/designer-agent.service';
import { renderPreview } from '../../src/modules/designer-agent/tools/render-preview';
import { lintScreen } from '../../src/modules/designer-agent/tools/screen-lint';
import {
  checkExpectations,
  widgetTypeCounts,
  type DesignWidget,
  type EvalCase,
} from './checks';
import { formatComparison, formatReport, type CaseResult } from './report';
import { ensureTags, resolveProject, resolveUser } from './setup';

function parseArgs(argv: string[]) {
  const args = new Map<string, string>();
  for (let i = 0; i < argv.length; i += 1)
    if (argv[i].startsWith('--'))
      args.set(
        argv[i].slice(2),
        argv[i + 1]?.startsWith('--') || argv[i + 1] === undefined
          ? 'true'
          : argv[++i],
      );
  return args;
}

const readResults = (dir: string): CaseResult[] =>
  (
    JSON.parse(readFileSync(join(resolve(dir), 'results.json'), 'utf8')) as {
      results: CaseResult[];
    }
  ).results;

async function webAvailable() {
  const url = process.env.AI_RENDER_WEB_URL || 'http://localhost:5173';
  try {
    await fetch(url, { signal: AbortSignal.timeout(3000) });
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const compare = args.get('compare');
  if (compare && args.get('with')) {
    console.log(
      formatComparison(readResults(compare), readResults(args.get('with')!)),
    );
    return;
  }

  const cases = (
    JSON.parse(
      readFileSync(join(__dirname, 'prompts.json'), 'utf8'),
    ) as EvalCase[]
  ).filter(
    (item) =>
      !args.get('only') || args.get('only')!.split(',').includes(item.id),
  );
  if (!cases.length) throw new Error('Không có case nào khớp --only.');
  const repeat = Math.max(1, Number(args.get('repeat') ?? 1));
  const concurrency = Math.max(1, Number(args.get('concurrency') ?? 1));
  let model = args.get('model');
  const startedAt = new Date().toISOString();
  const outDir = resolve(
    args.get('out') ?? join(__dirname, 'results'),
    startedAt.replace(/[:.]/g, '-'),
  );
  mkdirSync(outDir, { recursive: true });

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  const prisma = app.get(PrismaService, { strict: false });
  const agent = app.get(DesignerAgentService, { strict: false });
  const gateway = app.get(AgentGatewayService, { strict: false });
  const user = await resolveUser(prisma, args.get('user'));
  const project = await resolveProject(prisma, user.id, args.get('project'));
  const tagNames = await ensureTags(prisma, project.id);
  const status = await gateway.status();
  if (!status.connected)
    throw new Error(`Không kết nối được 9Router: ${status.message}`);
  if (!model || !status.models.some((m) => m.id === model)) {
    if (model)
      throw new Error(
        `Model ${model} không có trong 9Router: ${status.models.map((m) => m.id).join(', ')}`,
      );
    model = status.defaultModel;
  }
  const canRender = await webAvailable();
  console.log(
    `project ${project.name} (${project.id}), ${cases.length} case x ${repeat}, model ${model}, render ${canRender ? 'on' : 'off (web dev server unreachable)'}`,
  );

  // Counts model calls per request without touching the agent code.
  const counter = new AsyncLocalStorage<{ calls: number }>();
  const original = gateway.complete.bind(gateway);
  (gateway as unknown as { complete: typeof original }).complete = (...a) => {
    const store = counter.getStore();
    if (store) store.calls += 1;
    return original(...a);
  };

  const createdScreens: string[] = [];
  const results: CaseResult[] = [];
  const queue = cases.flatMap((item) =>
    Array.from({ length: repeat }, (_, i) => ({ item, run: i + 1 })),
  );

  async function runOne(item: EvalCase, run: number) {
    const base: CaseResult = {
      id: item.id,
      run,
      ok: false,
      ms: 0,
      modelSteps: 0,
      toolSteps: 0,
      widgets: 0,
      widgetTypes: {},
      lintScore: null,
      lintRules: [],
      expectations: [],
    };
    const started = Date.now();
    try {
      const screen = await prisma.screen.create({
        data: {
          projectId: project.id,
          name: `eval_${item.id.replace(/[^A-Za-z0-9]/g, '_')}_${Date.now().toString(36)}_${run}`,
          type: 'PAGE',
          width: item.screen.width,
          height: item.screen.height,
        },
      });
      createdScreens.push(screen.id);
      const conversation = await prisma.agentConversation.create({
        data: {
          projectId: project.id,
          userId: user.id,
          title: `eval ${item.id}`,
        },
      });
      const stats = { calls: 0 };
      const proposal = await counter.run(stats, () =>
        agent.chat(screen.id, user.id, {
          conversationId: conversation.id,
          requestId: randomUUID(),
          mode: 'auto',
          prompt: item.prompt,
          model,
          // The benchmark measures building; the outline step is a separate approval turn.
          outlineFirst: false,
          revision: 0,
          draft: { screen: { name: screen.name }, widgets: [] },
          skills: [],
        } as never),
      );
      base.modelSteps = stats.calls;
      base.model = (proposal as { model?: string }).model;
      if (proposal.kind !== 'proposal') {
        base.ok = true;
        base.answeredOnly = true;
        base.expectations = checkExpectations(item.expect, [], tagNames);
        return;
      }
      const p = proposal as unknown as {
        normalizedProposal: {
          design: { widgets: DesignWidget[] } & Record<string, unknown>;
        };
        steps?: unknown[];
        tagOperations?: unknown[];
      };
      const design = p.normalizedProposal.design;
      const lint = lintScreen(design as never, item.screen);
      base.ok = true;
      base.toolSteps = p.steps?.length ?? 0;
      base.widgets = design.widgets.length;
      base.widgetTypes = widgetTypeCounts(design.widgets);
      base.lintScore = lint.score;
      base.lintRules = lint.issues.map((issue) => issue.rule);
      base.expectations = checkExpectations(
        item.expect,
        design.widgets,
        tagNames,
        p.tagOperations?.length ?? 0,
      );
      if (canRender) {
        const rendered = await renderPreview.render({
          document: design,
          screen: { id: screen.id, projectId: project.id, ...item.screen },
        } as never);
        base.renderNote = rendered.image ? undefined : rendered.note;
        if (rendered.image) {
          base.image = `${item.id}-${run}.png`;
          writeFileSync(
            join(outDir, base.image),
            Buffer.from(rendered.image.split(',')[1], 'base64'),
          );
        }
      }
    } catch (error) {
      base.error = error instanceof Error ? error.message : String(error);
      if (error instanceof Error && error.stack)
        base.stack = error.stack.split('\n').slice(0, 8).join('\n');
      if (process.env.AI_DEBUG_EMPTY && error instanceof Error)
        console.warn('EVAL_STACK', error.stack);
    } finally {
      base.ms = Date.now() - started;
      results.push(base);
      const passed = base.expectations.filter((e) => e.passed).length;
      console.log(
        `${base.ok ? 'ok ' : 'ERR'} ${item.id}#${run} ${(base.ms / 1000).toFixed(1)}s widgets=${base.widgets} lint=${base.lintScore ?? '-'} exp=${passed}/${base.expectations.length}${base.error ? ` ${base.error.slice(0, 120)}` : ''}`,
      );
    }
  }

  try {
    const workers = Array.from(
      { length: Math.min(concurrency, queue.length) },
      async () => {
        for (let next = queue.shift(); next; next = queue.shift())
          await runOne(next.item, next.run);
      },
    );
    await Promise.all(workers);
  } finally {
    if (createdScreens.length)
      await prisma.screen
        .deleteMany({ where: { id: { in: createdScreens } } })
        .catch((e) => console.error('cleanup failed', e));
    await renderPreview.onModuleDestroy().catch(() => undefined);
    await app.close();
  }

  results.sort(
    (a, b) =>
      cases.findIndex((c) => c.id === a.id) -
        cases.findIndex((c) => c.id === b.id) || a.run - b.run,
  );
  const meta = { startedAt, model, repeat };
  writeFileSync(
    join(outDir, 'results.json'),
    JSON.stringify({ meta, results }, null, 2),
  );
  const report = formatReport(results, meta);
  writeFileSync(join(outDir, 'report.md'), report);
  console.log(`\n${report}\nKết quả: ${outDir}`);
  if (compare) {
    const text = formatComparison(readResults(compare), results);
    writeFileSync(join(outDir, 'compare.md'), text);
    console.log(`So với ${compare}:\n${text}`);
  }
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
