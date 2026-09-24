import { Type } from 'class-transformer';
import {
  IsString,
  IsDefined,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { SaveScreenDesignDto } from '../../screens/dto/save-screen-design.dto';

export class ValidateAgentDesignDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  assistantMessage: string;

  @IsDefined()
  @ValidateNested()
  @Type(() => SaveScreenDesignDto)
  design: SaveScreenDesignDto;
}
