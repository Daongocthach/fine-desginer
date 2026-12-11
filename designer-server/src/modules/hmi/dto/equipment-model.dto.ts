import {
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

/** A parametric equipment model to generate and store in the project. */
export class GenerateEquipmentModelDto {
  /** One of the kinds `GET assets/models/equipment` lists. */
  @IsString()
  @Matches(/^[a-z][a-z0-9_]{0,39}$/)
  kind!: string;

  /** Values by param key; missing ones take their default. Checked against the kind. */
  @IsOptional()
  @IsObject()
  params?: Record<string, unknown>;

  /** Asset name (without `.glb`); by default the kind, size and a hash of the params. */
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;
}
