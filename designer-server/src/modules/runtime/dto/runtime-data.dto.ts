import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  Max,
  Min,
  IsString,
  Matches,
  IsIn,
  IsBoolean,
  ValidateBy,
  IsArray,
  ArrayMinSize,
  ArrayMaxSize,
  ArrayUnique,
  ValidateNested,
  IsObject,
} from 'class-validator';
import { IDENTIFIER_PATTERN, COLUMN_TYPES } from '../runtime-sql.utils';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RuntimeDataQueryDto {
  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  offset = 0;

  @ApiPropertyOptional({ default: 50, minimum: 1, maximum: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit = 50;
}

export class RuntimeBackupDto {
  @ApiProperty({ example: 'runtime-20261104-090000.db' }) fileName: string;
  @ApiProperty() sizeBytes: number;
  @ApiProperty({ format: 'date-time' }) createdAt: string;
}

export class RuntimeTableInfoDto {
  @ApiProperty() name: string;
  @ApiProperty() rowCount: number;
}

export class RuntimeDataInfoDto {
  @ApiProperty() exists: boolean;
  @ApiProperty({ enum: ['runtime.db'] }) fileName: 'runtime.db';
  @ApiProperty() sizeBytes: number;
  @ApiProperty() walSizeBytes: number;
  @ApiProperty() schemaVersion: number;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  createdAt: string | null;
  @ApiProperty({ type: [RuntimeTableInfoDto] }) tables: RuntimeTableInfoDto[];
  @ApiProperty({ type: [RuntimeBackupDto] }) backups: RuntimeBackupDto[];
}

export class RuntimeColumnSchemaDto {
  @ApiProperty() name: string;
  @ApiProperty() type: string;
  @ApiProperty() notNull: boolean;
  @ApiProperty() primaryKey: boolean;
  @ApiProperty({ type: String, nullable: true }) defaultValue: string | null;
}

export class RuntimeDataRowsDto {
  @ApiProperty({ type: [String] }) columns: string[];
  @ApiProperty({ type: 'array', items: { type: 'array', items: {} } })
  rows: unknown[][];
  @ApiProperty() total: number;
  @ApiProperty({ type: 'array', items: { type: 'integer', nullable: true } })
  rowIds: (number | null)[];
  @ApiProperty() editable: boolean;
  @ApiProperty({ type: [RuntimeColumnSchemaDto] })
  schema: RuntimeColumnSchemaDto[];
}

export class RuntimeAddColumnDto {
  @ApiProperty({ pattern: IDENTIFIER_PATTERN.source, maxLength: 64 })
  @IsString()
  @Matches(IDENTIFIER_PATTERN)
  name: string;

  @ApiProperty({ enum: COLUMN_TYPES })
  @IsIn(COLUMN_TYPES)
  type: (typeof COLUMN_TYPES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  notNull?: boolean;

  @ApiPropertyOptional({
    oneOf: [{ type: 'string' }, { type: 'number' }],
    nullable: true,
  })
  @IsOptional()
  @ValidateBy({
    name: 'defaultLiteral',
    validator: {
      validate: (value) =>
        typeof value === 'string' ||
        (typeof value === 'number' && Number.isFinite(value)),
      defaultMessage: () =>
        'defaultValue must be a string, finite number or null',
    },
  })
  defaultValue?: string | number | null;
}

export class RuntimeCreateColumnDto extends RuntimeAddColumnDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  primaryKey?: boolean;
}

export class RuntimeCreateTableDto {
  @ApiProperty({ pattern: IDENTIFIER_PATTERN.source, maxLength: 64 })
  @IsString()
  @Matches(IDENTIFIER_PATTERN)
  name: string;

  @ApiProperty({ type: [RuntimeCreateColumnDto], minItems: 1, maxItems: 64 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(64)
  @ArrayUnique((column: unknown) =>
    column &&
    typeof column === 'object' &&
    'name' in column &&
    typeof column.name === 'string'
      ? column.name.toLowerCase()
      : column,
  )
  @ValidateNested({ each: true })
  @Type(() => RuntimeCreateColumnDto)
  columns: RuntimeCreateColumnDto[];
}

export class RuntimeRowValuesDto {
  @ApiProperty({
    type: 'object',
    additionalProperties: {
      oneOf: [{ type: 'string' }, { type: 'number' }, { type: 'boolean' }],
      nullable: true,
    },
  })
  @IsObject()
  @ValidateBy({
    name: 'rowValues',
    validator: {
      validate: (value) =>
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value) &&
        Object.values(value).every(
          (v) =>
            v === null ||
            typeof v === 'string' ||
            typeof v === 'boolean' ||
            (typeof v === 'number' && Number.isFinite(v)),
        ),
      defaultMessage: () =>
        'values must contain only strings, finite numbers, booleans or null',
    },
  })
  // Keep this record opaque during conversion, then validate the original JSON.
  // Recursive object conversion misinterprets valid column keys such as constructor.
  @Type(() => Boolean)
  @Transform(({ obj }: { obj: { values: unknown } }) => obj.values)
  values: Record<string, string | number | boolean | null>;
}

export class RuntimeRowResultDto {
  @ApiProperty({ type: 'integer' }) rowId: number;
}
