import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class GoogleLoginDto {
  @ApiProperty({ description: 'Google Identity Services ID token' })
  @IsString()
  @MinLength(1)
  @MaxLength(8192)
  credential!: string;

  @ApiProperty({ description: 'Browser-bound login nonce supplied by the auth proxy' })
  @IsString()
  @MinLength(32)
  @MaxLength(128)
  nonce!: string;
}
