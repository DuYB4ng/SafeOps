import { ApiProperty, IntersectionType, PartialType, PickType } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';
import { CreateIncidentDto } from '../../incidents/dto/incident.dto';

export class ConfirmAlertDto extends IntersectionType(
  PickType(CreateIncidentDto, ['title']),
  PartialType(
    PickType(CreateIncidentDto, [
      'incidentTypeId',
      'priority',
      'latitude',
      'longitude',
      'locationDescription',
    ]),
  ),
) {}

export class MergeAlertDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  targetIncidentId!: string;
}
