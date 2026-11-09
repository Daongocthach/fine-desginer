import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Max, Min, ValidateIf } from 'class-validator';

export class UpdateProjectRuntimePortDto {
  @ApiProperty({
    type: Number,
    nullable: true,
    required: true,
    example: 9001,
    description: 'Cổng runtime trong dải hợp lệ, hoặc null để bỏ gán',
  })
  @ValidateIf((_dto: UpdateProjectRuntimePortDto, value: unknown) => value !== null)
  @IsInt({ message: 'Cổng runtime phải là số nguyên' })
  @Min(1024, { message: 'Cổng runtime phải từ 1024 đến 65535' })
  @Max(65535, { message: 'Cổng runtime phải từ 1024 đến 65535' })
  port: number | null;
}

export class ProjectRuntimePortResponseDto {
  @ApiProperty({ type: Number, nullable: true })
  runtimePort: number | null;

  @ApiProperty({ type: Number, nullable: true })
  first: number | null;

  @ApiProperty({ type: Number, nullable: true })
  last: number | null;
}
