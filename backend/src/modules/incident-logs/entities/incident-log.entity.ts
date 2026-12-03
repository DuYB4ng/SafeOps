import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { LogAction, LogActorType } from '../../../common/enums';
import { CreatedUuidEntity } from '../../../shared/entities/base-uuid.entity';
import { Incident } from '../../incidents/entities/incident.entity';
import { User } from '../../users/entities/user.entity';

@Entity('incident_logs')
@Index('IDX_incident_logs_incident_created', ['incidentId', 'createdAt'])
@Check('CHK_incident_logs_actor_type', "actor_type IN ('USER', 'SYSTEM')")
@Check(
  'CHK_incident_logs_action',
  "action IN ('STATUS_CHANGED', 'FIELD_UPDATED', 'PRIORITY_CHANGED', 'DISPATCH_CREATED', 'DISPATCH_STATUS_CHANGED', 'ALERT_CONFIRMED', 'ALERT_MERGED', 'ATTACHMENT_ADDED', 'REOPENED')",
)
export class IncidentLog extends CreatedUuidEntity {
  @Column({ type: 'uuid' })
  incidentId!: string;

  @ManyToOne(() => Incident, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'incident_id' })
  incident!: Relation<Incident>;

  @Column({ type: 'uuid', nullable: true })
  actorId!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'actor_id' })
  actor!: Relation<User> | null;

  @Column({ type: 'varchar', length: 10 })
  actorType!: LogActorType;

  @Column({ type: 'varchar', length: 50 })
  action!: LogAction;

  @Column({ type: 'text', nullable: true })
  fromValue!: string | null;

  @Column({ type: 'text', nullable: true })
  toValue!: string | null;

  @Column({ type: 'text', nullable: true })
  reason!: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata!: Record<string, unknown> | null;
}
