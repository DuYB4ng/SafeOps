import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class RefreshTokenDto {
  @ApiProperty({ description: 'Opaque refresh token returned by login/refresh' })
  @Transform(({ obj }: { obj: Record<string, unknown> }) => obj.refreshToken)
  @IsString()
  @MinLength(1)
  @MaxLength(512)
  refreshToken!: string;
}
