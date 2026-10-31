import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { UserThrottlerGuard } from '../../common/guards/user-throttler.guard';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { CommitProjectImportDto } from './dto/project-import.dto';
import { ProjectImportService } from './project-import.service';

/** Import of a project package (ZIP exported from a READY release) as a new project. */
@ApiTags('Project imports')
@ApiBearerAuth()
@Controller('project-imports')
@Permissions('projects.create')
export class ProjectImportController {
  constructor(private readonly imports: ProjectImportService) {}

  /** Uploads and validates a package; returns its summary and the connections to map. Writes no project data. */
  @Post()
  @HttpCode(200)
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Upload and inspect a project package (ZIP)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  // Storage and count limits come from MulterModule; the package size is not limited.
  @UseInterceptors(FileInterceptor('file'))
  inspect(
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.imports.inspect(file?.path, user);
  }

  /** Creates the project (STOPPED, unpublished, importer as ADMIN). */
  @Post(':importId/commit')
  @HttpCode(201)
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  commit(
    @Param('importId', ParseUUIDPipe) importId: string,
    @Body() dto: CommitProjectImportDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.imports.commit(importId, dto, user);
  }

  @Delete(':importId')
  cancel(
    @Param('importId', ParseUUIDPipe) importId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.imports.cancel(importId, user);
  }
}
