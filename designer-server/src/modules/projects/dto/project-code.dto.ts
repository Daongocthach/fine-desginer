import { ApiProperty } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateProjectCodeDto {
  @ApiProperty({ enum: ['HTML', 'SCRIPT'] })
  @IsIn(['HTML', 'SCRIPT'])
  kind: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  @Matches(/\S/)
  name: string;

  @ApiProperty({ maxLength: 100000 })
  @IsString()
  @MaxLength(100000)
  source: string;
}

export class UpdateProjectCodeDto extends CreateProjectCodeDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  revision: number;
}
