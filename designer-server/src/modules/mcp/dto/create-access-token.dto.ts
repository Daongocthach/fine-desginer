import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  ACCESS_TOKEN_SCOPES,
  type AccessTokenScope,
} from '../access-tokens.service';

export class CreateAccessTokenDto {
  @ApiProperty({ example: 'Claude Code trên laptop' })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name: string;

  @ApiProperty({ enum: ACCESS_TOKEN_SCOPES, default: 'READ' })
  @IsIn(ACCESS_TOKEN_SCOPES)
  scope: AccessTokenScope;

  /** Days until the token expires; omitted: no expiry. */
  @ApiPropertyOptional({ minimum: 1, maximum: 365 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  expiresInDays?: number;
}
