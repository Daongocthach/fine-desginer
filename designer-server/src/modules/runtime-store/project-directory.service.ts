import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { RuntimeStoreService } from './runtime-store.service';

/** Explicit opt-in application schema, never provisioned for unrelated projects. */
export const PROJECT_DIRECTORY_SCHEMA = `
CREATE TABLE IF NOT EXISTS workshops (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK(length(trim(name)) BETWEEN 1 AND 150),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  workshop_id TEXT NOT NULL REFERENCES workshops(id) ON DELETE RESTRICT,
  name TEXT NOT NULL COLLATE NOCASE CHECK(length(trim(name)) BETWEEN 1 AND 150),
  description TEXT NOT NULL DEFAULT '',
  runtime_url TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(workshop_id, name)
);
CREATE INDEX IF NOT EXISTS directory_projects_workshop ON projects(workshop_id);
CREATE TRIGGER IF NOT EXISTS directory_workshops_updated AFTER UPDATE OF name ON workshops
BEGIN UPDATE workshops SET updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=NEW.id; END;
CREATE TRIGGER IF NOT EXISTS directory_projects_updated AFTER UPDATE OF workshop_id,name,description,runtime_url ON projects
BEGIN UPDATE projects SET updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=NEW.id; END;
`;

export const DIRECTORY_OPERATIONS = [
  'list',
  'createWorkshop',
  'createProject',
] as const;
export type DirectoryOperation = (typeof DIRECTORY_OPERATIONS)[number];

/** Fixed parameterized operations, exposed only by explicitly saved project API functions. */
@Injectable()
export class ProjectDirectoryService {
  constructor(private readonly store: RuntimeStoreService) {}

  initialize(projectId: string) {
    return this.store.withDatabase(projectId, (db) => {
      db.exec('BEGIN IMMEDIATE');
      try {
        db.exec(PROJECT_DIRECTORY_SCHEMA);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    });
  }

  async call(
    projectId: string,
    operation: unknown,
    vars: Record<string, unknown>,
  ) {
    if (!(DIRECTORY_OPERATIONS as readonly unknown[]).includes(operation))
      throw new BadRequestException('Unknown directory operation');
    return this.store.withDatabase(projectId, (db) => {
      if (operation === 'list') return this.list(db);
      const name = requiredText(vars.name, 'Name', 150);
      const id = randomUUID();
      try {
        if (operation === 'createWorkshop') {
          db.prepare('INSERT INTO workshops (id,name) VALUES (?,?)').run(
            id,
            name,
          );
          return db.prepare('SELECT * FROM workshops WHERE id=?').get(id);
        }
        const workshopId = requiredText(vars.workshopId, 'Workshop', 36);
        if (!db.prepare('SELECT id FROM workshops WHERE id=?').get(workshopId))
          throw new NotFoundException('Workshop not found');
        const description = optionalText(vars.description, 'Description', 2000);
        const runtimeUrl = requiredText(vars.runtimeUrl, 'Runtime URL', 2000);
        if (!validRuntimeUrl(runtimeUrl))
          throw new BadRequestException(
            'Runtime URL must be an HTTP(S) URL without credentials',
          );
        db.prepare(
          'INSERT INTO projects (id,workshop_id,name,description,runtime_url) VALUES (?,?,?,?,?)',
        ).run(id, workshopId, name, description, runtimeUrl);
        return db.prepare('SELECT * FROM projects WHERE id=?').get(id);
      } catch (error) {
        if (
          error &&
          typeof error === 'object' &&
          'message' in error &&
          String(error.message).includes('UNIQUE constraint failed')
        )
          throw new BadRequestException('This name already exists');
        throw error;
      }
    });
  }

  private list(db: DatabaseSync) {
    const workshops = db
      .prepare('SELECT * FROM workshops ORDER BY created_at,rowid')
      .all();
    const projects = db
      .prepare('SELECT * FROM projects ORDER BY created_at,rowid')
      .all();
    return workshops.map((workshop) => ({
      ...workshop,
      projects: projects.filter(
        (project) => project.workshop_id === workshop.id,
      ),
    }));
  }
}

function requiredText(value: unknown, label: string, max: number): string {
  const text = optionalText(value, label, max);
  if (!text) throw new BadRequestException(`${label} is required`);
  return text;
}

function optionalText(value: unknown, label: string, max: number): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string' || value.trim().length > max)
    throw new BadRequestException(`${label} is invalid`);
  return value.trim();
}

function validRuntimeUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      ['http:', 'https:'].includes(url.protocol) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}
