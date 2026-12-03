import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { NotificationType } from '../../../common/enums';
import { CreatedUuidEntity } from '../../../shared/entities/base-uuid.entity';
import { User } from '../../users/entities/user.entity';

@Entity('notifications')
@Index('IDX_notifications_user_read', ['userId', 'isRead', 'createdAt'])
@Index('IDX_notifications_unread', ['userId', 'createdAt'], { where: 'is_read = false' })
@Check(
  'CHK_notifications_type',
  "type IN ('ALERT_HIGH_PRIORITY', 'DISPATCH_ASSIGNED', 'DISPATCH_DECLINED', 'DISPATCH_CANCELLED', 'INCIDENT_RESOLVED', 'REPORT_UPDATED', 'SLA_BREACHED')",
)
export class Notification extends CreatedUuidEntity {
  @Column({ type: 'uuid' })
  userId!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id' })
  user!: Relation<User>;

  @Column({ type: 'varchar', length: 30 })
  type!: NotificationType;

  @Column({ type: 'varchar', length: 255 })
  title!: string;

  @Column({ type: 'text', nullable: true })
  body!: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  link!: string | null;

  @Column({ type: 'boolean', default: false })
  isRead!: boolean;
}
