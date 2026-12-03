import { Check, Column, Entity, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { CreatedUuidEntity } from '../../../shared/entities/base-uuid.entity';
import { Alert } from './alert.entity';

@Entity('alert_attachments')
@Check('CHK_alert_attachments_size', 'file_size > 0 AND file_size <= 5242880')
export class AlertAttachment extends CreatedUuidEntity {
  @Column({ type: 'uuid' })
  alertId!: string;

  @ManyToOne(() => Alert, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'alert_id' })
  alert!: Relation<Alert>;

  @Column({ type: 'varchar', length: 500 })
  filePath!: string;

  @Column({ type: 'varchar', length: 255 })
  originalName!: string;

  @Column({ type: 'integer' })
  fileSize!: number;

  @Column({ type: 'varchar', length: 100 })
  mimeType!: string;
}
