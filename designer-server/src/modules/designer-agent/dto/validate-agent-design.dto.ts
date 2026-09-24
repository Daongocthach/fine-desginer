import { Type } from 'class-transformer';
import {
  IsString,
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

  @ValidateNested()
  @Type(() => SaveScreenDesignDto)
  design: SaveScreenDesignDto;
}
