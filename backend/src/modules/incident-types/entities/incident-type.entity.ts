import { Column, Entity, Unique } from 'typeorm';
import { UnitType } from '../../../common/enums';
import { UpdatedUuidEntity } from '../../../shared/entities/base-uuid.entity';

@Entity('incident_types')
@Unique('UQ_incident_types_code', ['code'])
export class IncidentType extends UpdatedUuidEntity {
  @Column({ type: 'varchar', length: 50 })
  code!: string;

  @Column({ type: 'varchar', length: 100 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @Column({ type: 'jsonb', default: [] })
  suggestedUnitTypes!: UnitType[];

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ type: 'integer', default: 0 })
  displayOrder!: number;
}
