import {
  Check,
  Column,
  Entity,
  Index,
  VersionColumn,
  JoinColumn,
  ManyToOne,
  type Relation,
} from 'typeorm';
import { DispatchStatus } from '../../../common/enums';
import { BaseUuidEntity } from '../../../shared/entities/base-uuid.entity';
import { Incident } from '../../incidents/entities/incident.entity';
import { Unit } from '../../units/entities/unit.entity';
import { User } from '../../users/entities/user.entity';

@Entity('dispatches')
@Index('IDX_dispatches_incident', ['incidentId'])
@Index('IDX_dispatches_unit_status', ['unitId', 'status'])
@Index('IDX_dispatches_status', ['status'])
@Index('IDX_dispatches_active_unit', ['unitId'], {
  where: "status IN ('ASSIGNED','ACCEPTED','EN_ROUTE','ON_SCENE')",
})
@Check(
  'CHK_dispatches_status',
  "status IN ('ASSIGNED', 'ACCEPTED', 'EN_ROUTE', 'ON_SCENE', 'DONE', 'DECLINED', 'CANCELLED')",
)
export class Dispatch extends BaseUuidEntity {
  @Column({ type: 'uuid' })
  incidentId!: string;

  @ManyToOne(() => Incident, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'incident_id' })
  incident!: Relation<Incident>;

  @Column({ type: 'uuid' })
  unitId!: string;

  @ManyToOne(() => Unit, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'unit_id' })
  unit!: Relation<Unit>;

  @Column({ type: 'uuid' })
  assignedById!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'assigned_by_id' })
  assignedBy!: Relation<User>;

  @Column({ type: 'varchar', length: 20, default: DispatchStatus.ASSIGNED })
  status!: DispatchStatus;

  @Column({ type: 'text', nullable: true })
  instruction!: string | null;

  @Column({ type: 'text', nullable: true })
  declineReason!: string | null;

  @Column({ type: 'text', nullable: true })
  cancelReason!: string | null;

  @Column({ type: 'text', nullable: true })
  resultNote!: string | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  assignedAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  acceptedAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  enRouteAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  onSceneAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  doneAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  declinedAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  cancelledAt!: Date | null;

  @VersionColumn({ default: 1 })
  version!: number;
}
