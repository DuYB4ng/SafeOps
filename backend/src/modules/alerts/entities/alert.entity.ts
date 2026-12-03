import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { AlertSource, AlertStatus, IncidentPriority } from '../../../common/enums';
import { BaseUuidEntity } from '../../../shared/entities/base-uuid.entity';
import { numericTransformer } from '../../../shared/entities/numeric.transformer';
import { Incident } from '../../incidents/entities/incident.entity';
import { IncidentType } from '../../incident-types/entities/incident-type.entity';
import { User } from '../../users/entities/user.entity';

@Entity('alerts')
@Index('IDX_alerts_status_received', ['status', 'receivedAt'])
@Index('IDX_alerts_reporter', ['reporterId'])
@Index('IDX_alerts_sla', ['status', 'confirmSlaBreachedAt'])
@Index('IDX_alerts_new_location', ['incidentTypeId', 'latitude', 'longitude', 'receivedAt'], {
  where: "status = 'NEW'",
})
@Check('CHK_alerts_source', "source IN ('REPORTER', 'OPERATOR', 'AUTOMATED')")
@Check('CHK_alerts_priority', "priority IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')")
@Check('CHK_alerts_status', "status IN ('NEW', 'CONFIRMED', 'DISMISSED', 'MERGED')")
export class Alert extends BaseUuidEntity {
  @Column({ type: 'varchar', length: 20 })
  source!: AlertSource;

  @Column({ type: 'uuid', nullable: true })
  reporterId!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'reporter_id' })
  reporter!: Relation<User> | null;

  @Column({ type: 'uuid', nullable: true })
  operatorId!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'operator_id' })
  operator!: Relation<User> | null;

  @Column({ type: 'uuid', nullable: true })
  incidentTypeId!: string | null;

  @ManyToOne(() => IncidentType, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'incident_type_id' })
  incidentType!: Relation<IncidentType> | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  priority!: IncidentPriority | null;

  @Column({ type: 'text' })
  description!: string;

  @Column({ type: 'decimal', precision: 10, scale: 7, transformer: numericTransformer })
  latitude!: number;

  @Column({ type: 'decimal', precision: 10, scale: 7, transformer: numericTransformer })
  longitude!: number;

  @Column({ type: 'varchar', length: 500, nullable: true })
  locationDescription!: string | null;

  @Column({ type: 'varchar', length: 20, default: AlertStatus.NEW })
  status!: AlertStatus;

  @Column({ type: 'uuid', nullable: true })
  incidentId!: string | null;

  @ManyToOne(() => Incident, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'incident_id' })
  incident!: Relation<Incident> | null;

  @Column({ type: 'text', nullable: true })
  dismissReason!: string | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  receivedAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  handledAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  confirmSlaBreachedAt!: Date | null;
}
