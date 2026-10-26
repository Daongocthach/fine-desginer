import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../database/prisma.service';
import type { StoredTagValue } from '../tag-value-store.service';
import { variableTagId, variableValueKey } from './internal-variable';

/**
 * Current values of internal variables. Unlike TagValueStore (a cache of PLC
 * readings that expires), this is where the values live: they are stored in
 * PostgreSQL (internal_variable_values, one row per written variable), so they
 * survive restarts and are backed up with the database, and are only removed
 * with the variable or its datasource.
 *
 * Every poll cycle reads them, so the values of a datasource are loaded once
 * and then served from memory; writes go to the database first. This server
 * is the only writer (one instance per site), so the copy stays current.
 */
@Injectable()
export class InternalVariableStore {
  private readonly loaded = new Map<
    string,
    Promise<Map<string, StoredTagValue>>
  >();

  constructor(private readonly prisma: PrismaService) {}

  async read(
    datasourceId: string,
    keys: string[],
  ): Promise<Map<string, StoredTagValue>> {
    if (!keys.length) return new Map();
    const stored = await this.values(datasourceId);
    const values = new Map<string, StoredTagValue>();
    for (const key of keys) {
      const value = stored.get(key);
      if (value) values.set(key, value);
    }
    return values;
  }

  async write(
    datasourceId: string,
    key: string,
    value: StoredTagValue,
  ): Promise<void> {
    const tagId = variableTagId(key);
    if (!tagId) return;
    const data = {
      datasourceId,
      value:
        value.value === null || value.value === undefined
          ? Prisma.DbNull
          : (value.value as Prisma.InputJsonValue),
      quality: value.quality,
      valueTimestamp: new Date(value.timestamp),
      updatedAt: new Date(value.readAt),
    };
    const stored = await this.values(datasourceId);
    await this.prisma.internalVariableValue.upsert({
      where: { tagId },
      create: { tagId, ...data },
      update: data,
    });
    stored.set(key, value);
  }

  async remove(datasourceId: string, keys: string[]): Promise<void> {
    if (!keys.length) return;
    const tagIds = keys.map(variableTagId).filter((id): id is string => !!id);
    await this.prisma.internalVariableValue.deleteMany({
      where: { tagId: { in: tagIds } },
    });
    const stored = await this.loaded.get(datasourceId)?.catch(() => undefined);
    for (const key of keys) stored?.delete(key);
  }

  /** Forgets every value of a datasource (deleted). */
  async clear(datasourceId: string): Promise<void> {
    this.loaded.delete(datasourceId);
    await this.prisma.internalVariableValue.deleteMany({
      where: { datasourceId },
    });
  }

  private values(datasourceId: string): Promise<Map<string, StoredTagValue>> {
    let pending = this.loaded.get(datasourceId);
    if (!pending) {
      pending = this.load(datasourceId);
      this.loaded.set(datasourceId, pending);
      // A failed load is retried by the next call.
      pending.catch(() => {
        if (this.loaded.get(datasourceId) === pending)
          this.loaded.delete(datasourceId);
      });
    }
    return pending;
  }

  private async load(
    datasourceId: string,
  ): Promise<Map<string, StoredTagValue>> {
    const rows = await this.prisma.internalVariableValue.findMany({
      where: { datasourceId },
      select: {
        tagId: true,
        value: true,
        quality: true,
        valueTimestamp: true,
        updatedAt: true,
      },
    });
    return new Map(
      rows.map((row) => [
        variableValueKey(row.tagId),
        {
          value: row.value ?? null,
          quality: row.quality,
          timestamp: row.valueTimestamp.toISOString(),
          readAt: row.updatedAt.getTime(),
        },
      ]),
    );
  }
}
