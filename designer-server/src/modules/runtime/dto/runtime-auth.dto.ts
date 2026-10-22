import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

/** Employee codes (MSNV): letters, digits and . _ - (case-insensitive, stored upper-case). */
export const RUNTIME_EMPLOYEE_CODE_PATTERN = /^\s*[A-Za-z0-9._-]+\s*$/;

export class RuntimeLoginDto {
  @ApiProperty({ example: 'NV001', description: 'Employee code (MSNV)' })
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  employeeCode: string;

  @ApiProperty({ example: 'Operator@123' })
  @IsString()
  @MaxLength(72)
  password: string;
}

export class RuntimeRegisterDto {
  @ApiProperty({ example: 'NV001', description: 'Employee code (MSNV)' })
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  @Matches(RUNTIME_EMPLOYEE_CODE_PATTERN, {
    message: 'employeeCode may only contain letters, digits, ".", "_" and "-"',
  })
  employeeCode: string;

  @ApiProperty({ minLength: 6, example: 'Operator@123' })
  @IsString()
  @MinLength(6)
  @MaxLength(72)
  password: string;

  @ApiProperty({ example: 'Sản xuất' })
  @IsString()
  @Matches(/\S/, { message: 'department must not be empty' })
  @MaxLength(150)
  department: string;

  @ApiProperty({ example: 'Xưởng 1' })
  @IsString()
  @Matches(/\S/, { message: 'workshop must not be empty' })
  @MaxLength(150)
  workshop: string;
}
