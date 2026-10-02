import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { ReleasesService } from '../hmi/releases.service';
import { WriteTagValueDto } from './dto/write-tag-value.dto';
import { OpcUaClientService } from './opc-ua-client.service';
import { connectionBlocked } from './tag-values.service';

export interface TagWriteResult {
  tagId: string;
  /** OPC UA status of the write, e.g. "Good". */
  status: string;
  timestamp: string;
}

/** Tag access values that allow writing from widgets. */
const WRITABLE_ACCESS = new Set(['WRITE', 'READ_WRITE']);

/**
 * Writes a value to the PLC node of one tag (widget write actions and
 * WRITE/TWO_WAY bindings). Only tags marked writable can be written, and the
 * same designer/runtime connection rule as reading applies.
 */
@Injectable()
export class TagWriteService {
  private readonly logger = new Logger(TagWriteService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly opcUaClient: OpcUaClientService,
    @Optional() private readonly releases?: ReleasesService,
  ) {}

  async write(
    projectId: string,
    dto: WriteTagValueDto,
    userId?: string,
  ): Promise<TagWriteResult> {
    const value = dto.value;
    if (
      typeof value !== 'number' &&
      typeof value !== 'boolean' &&
      typeof value !== 'string'
    )
      throw new BadRequestException(
        'value must be a number, boolean or string',
      );
    if (typeof value === 'string' && value.length > 4096)
      throw new BadRequestException('value is too long');

    const tag = await this.prisma.tag.findFirst({
      where: { id: dto.tagId, projectId },
      select: {
        id: true,
        address: true,
        access: true,
        datasourceId: true,
        datasource: { select: { type: true, config: true } },
        project: { select: { status: true } },
      },
    });
    if (!tag) throw new NotFoundException('Tag not found');
    if (!WRITABLE_ACCESS.has(tag.access.trim().toUpperCase()))
      throw new ForbiddenException('Tag is read-only');
    if (tag.datasource.type.trim().toUpperCase() !== 'OPC_UA')
      throw new BadRequestException('Only OPC UA tags can be written');
    const consumer = dto.consumer ?? 'runtime';
    const blocked = connectionBlocked(consumer, tag.project.status);
    if (blocked) throw new ConflictException(blocked);
    // Runtime writes are limited to tags the active release writes (write
    // actions and write bindings); a client cannot write arbitrary tags.
    if (consumer === 'runtime' && this.releases) {
      const writable = await this.releases.writableTagIds(projectId);
      if (!writable.has(tag.id))
        throw new ForbiddenException(
          'The published screens do not write this tag',
        );
    }

    const config = this.opcUaClient.parseConfig(tag.datasource.config);
    const status = await this.opcUaClient.write(config, tag.address, value);
    // Audit trail of PLC writes (ids and status only).
    this.logger.log(
      `Tag write project=${projectId} tag=${tag.id} user=${userId ?? 'unknown'} status=${status}`,
    );
    if (status !== 'Good')
      throw new ConflictException(
        `OPC UA server rejected the write: ${status}`,
      );
    return { tagId: tag.id, status, timestamp: new Date().toISOString() };
  }
}
