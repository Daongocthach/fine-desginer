import { BadRequestException, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PrismaService } from '../../database/prisma.service';
import type { GenerateEquipmentModelDto } from './dto/equipment-model.dto';
import {
  EQUIPMENT_KINDS,
  equipmentKind,
  generateEquipment,
  type GeneratedEquipment,
} from './equipment';
import { storeGeneratedModel } from './equipment/store-generated';
import { ModelAssetsService } from './model-assets.service';

/** Default asset name: readable kind and size, plus a hash so other params get their own model. */
export function equipmentModelName(generated: GeneratedEquipment): string {
  const hash = createHash('sha1')
    .update(JSON.stringify(generated.params))
    .digest('hex')
    .slice(0, 6);
  const size = generated.size.map((side) => Number(side.toFixed(2)));
  return `${generated.kind} ${size.join('x')}m ${hash}`;
}

/** Component library of parametric equipment models for the 3D editor. */
@Injectable()
export class EquipmentModelsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly modelAssets: ModelAssetsService,
  ) {}

  catalog() {
    return {
      kinds: EQUIPMENT_KINDS.map((kind) => ({
        kind: kind.kind,
        category: kind.category,
        summary: kind.summary,
        params: kind.params,
      })),
    };
  }

  /** Generates the model and stores it (same kind + params reuses the stored one). */
  async generate(projectId: string, dto: GenerateEquipmentModelDto) {
    const spec = equipmentKind(dto.kind);
    if (!spec)
      throw new BadRequestException(
        `Không có loại "${dto.kind}". Có: ${EQUIPMENT_KINDS.map((kind) => kind.kind).join(', ')}.`,
      );
    const generated = generateEquipment(spec.kind, dto.params ?? {});
    const stored = await storeGeneratedModel(
      this.modelAssets,
      this.prisma,
      projectId,
      dto.name?.trim() || equipmentModelName(generated),
      generated.glb,
    );
    return {
      kind: generated.kind,
      category: spec.category,
      params: generated.params,
      id: stored.id,
      name: stored.name,
      url: stored.url,
      reused: stored.reused,
      size: generated.size,
      parts: generated.parts,
      signals: generated.signals,
      ports: generated.ports,
    };
  }
}
