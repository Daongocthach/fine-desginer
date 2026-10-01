import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateProjectSymbolDto {
  @ApiProperty({ maxLength: 150 })
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  @Matches(/\S/)
  name: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiProperty({
    description:
      '{ width, height, widgets[] }: widgets with geometry relative to the symbol top-left corner.',
    example: { width: 220, height: 84, widgets: [] },
  })
  @IsObject()
  definition: Record<string, unknown>;
}

export class UpdateProjectSymbolDto extends CreateProjectSymbolDto {
  @ApiProperty({ description: 'Revision the edit is based on.' })
  @IsInt()
  @Min(1)
  revision: number;
}
