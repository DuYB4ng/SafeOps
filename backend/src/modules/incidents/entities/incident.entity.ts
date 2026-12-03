import {
  Check,
  Column,
  Entity,
  Index,
  Unique,
  VersionColumn,
  JoinColumn,
  ManyToOne,
  type Relation,
} from 'typeorm';
import { IncidentPriority, IncidentStatus } from '../../../common/enums';
import { BaseUuidEntity } from '../../../shared/entities/base-uuid.entity';
import { numericTransformer } from '../../../shared/entities/numeric.transformer';
import { IncidentType } from '../../incident-types/entities/incident-type.entity';
import { User } from '../../users/entities/user.entity';

@Entity('incidents')
@Index('IDX_incidents_status', ['status'])
@Index('IDX_incidents_priority_status', ['priority', 'status'])
@Index('IDX_incidents_created_at', ['createdAt'])
@Index('IDX_incidents_reporter', ['reporterId'])
@Index('IDX_incidents_type', ['incidentTypeId'])
@Index('IDX_incidents_sla', ['status', 'dispatchSlaBreachedAt'])
@Unique('UQ_incidents_code', ['code'])
@Check('CHK_incidents_priority', "priority IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')")
@Check(
  'CHK_incidents_status',
  "status IN ('NEW', 'CONFIRMED', 'DISPATCHED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'CANCELLED')",
)
export class Incident extends BaseUuidEntity {
  @Column({ type: 'varchar', length: 30 })
  code!: string;

  @Column({ type: 'varchar', length: 255 })
  title!: string;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @Column({ type: 'uuid' })
  incidentTypeId!: string;

  @ManyToOne(() => IncidentType, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'incident_type_id' })
  incidentType!: Relation<IncidentType>;

  @Column({ type: 'varchar', length: 20 })
  priority!: IncidentPriority;

  @Column({ type: 'varchar', length: 20, default: IncidentStatus.NEW })
  status!: IncidentStatus;

  @Column({ type: 'decimal', precision: 10, scale: 7, transformer: numericTransformer })
  latitude!: number;

  @Column({ type: 'decimal', precision: 10, scale: 7, transformer: numericTransformer })
  longitude!: number;

  @Column({ type: 'varchar', length: 500, nullable: true })
  locationDescription!: string | null;

  @Column({ type: 'uuid', nullable: true })
  reporterId!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'reporter_id' })
  reporter!: Relation<User> | null;

  @Column({ type: 'uuid' })
  createdById!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy!: Relation<User>;

  @Column({ type: 'uuid', nullable: true })
  confirmedById!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'confirmed_by_id' })
  confirmedBy!: Relation<User> | null;

  @Column({ type: 'text', nullable: true })
  resolutionNote!: string | null;

  @Column({ type: 'text', nullable: true })
  cancelReason!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  confirmedAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  firstDispatchedAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  firstOnSceneAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  resolvedAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  closedAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  cancelledAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  dispatchSlaBreachedAt!: Date | null;

  @VersionColumn({ default: 1 })
  version!: number;
}
