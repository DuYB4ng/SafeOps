import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { UserRole } from '../../../common/enums';
import { PaginationQueryDto } from '../../../shared/dto/pagination-query.dto';
import { RegisterDto } from '../../auth/dto/register.dto';

export class CreateUserDto extends RegisterDto {
  @ApiProperty({ enum: UserRole })
  @Transform(({ obj }: { obj: Record<string, unknown> }) => obj.role)
  @IsEnum(UserRole)
  role!: UserRole;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @Transform(({ obj }: { obj: Record<string, unknown> }) => obj.unitId)
  @IsOptional()
  @IsUUID()
  unitId?: string | null;
}

export class UpdateUserDto {
  @ApiPropertyOptional({ maxLength: 255 })
  @Transform(({ obj }: { obj: Record<string, unknown> }) =>
    typeof obj.fullName === 'string' ? obj.fullName.trim() : obj.fullName,
  )
  @ValidateIf((_o, value: unknown) => value !== undefined)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  fullName?: string;

  @ApiPropertyOptional({ nullable: true, pattern: '^[0-9]{10}$' })
  @Transform(({ obj }: { obj: Record<string, unknown> }) => obj.phone)
  @IsOptional()
  @IsString()
  @Matches(/^[0-9]{10}$/)
  phone?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @Transform(({ obj }: { obj: Record<string, unknown> }) => obj.unitId)
  @IsOptional()
  @IsUUID()
  unitId?: string | null;
}

export class ChangeRoleDto {
  @ApiProperty({ enum: UserRole })
  @Transform(({ obj }: { obj: Record<string, unknown> }) => obj.role)
  @IsEnum(UserRole)
  role!: UserRole;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @Transform(({ obj }: { obj: Record<string, unknown> }) => obj.unitId)
  @IsOptional()
  @IsUUID()
  unitId?: string | null;
}

export class ChangeUserStatusDto {
  @ApiProperty()
  @Transform(({ obj }: { obj: Record<string, unknown> }) => obj.isActive)
  @IsBoolean()
  isActive!: boolean;
}

export class UserQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: UserRole })
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @IsOptional()
  @IsIn(['true', 'false'])
  isActive?: string;

  @ApiPropertyOptional({ maxLength: 255 })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  search?: string;
}
