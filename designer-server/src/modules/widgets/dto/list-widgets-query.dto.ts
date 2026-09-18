import { IsOptional, IsUUID } from 'class-validator';

export class ListWidgetsQueryDto {
  @IsOptional()
  @IsUUID()
  screenId?: string;
}
