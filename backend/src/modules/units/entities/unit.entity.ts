import { Check, Column, Entity, Index, VersionColumn } from 'typeorm';
import { UnitStatus, UnitType } from '../../../common/enums';
import { BaseUuidEntity } from '../../../shared/entities/base-uuid.entity';
import { numericTransformer } from '../../../shared/entities/numeric.transformer';

@Entity('units')
@Index('IDX_units_type_status', ['type', 'status'])
@Check('CHK_units_type', "type IN ('SECURITY', 'FIRE_FIGHTING', 'MEDICAL', 'TECHNICAL')")
@Check('CHK_units_status', "status IN ('AVAILABLE', 'BUSY', 'OFFLINE')")
export class Unit extends BaseUuidEntity {
  @Column({ type: 'varchar', length: 255 })
  name!: string;

  @Column({ type: 'varchar', length: 20 })
  type!: UnitType;

  @Column({ type: 'varchar', length: 20, default: UnitStatus.OFFLINE })
  status!: UnitStatus;

  @Column({ type: 'varchar', length: 255, nullable: true })
  area!: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  contactInfo!: string | null;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 7,
    transformer: numericTransformer,
    nullable: true,
  })
  latitude!: number | null;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 7,
    transformer: numericTransformer,
    nullable: true,
  })
  longitude!: number | null;

  @VersionColumn({ default: 1 })
  version!: number;
}
