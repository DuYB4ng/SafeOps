import { Column, Entity, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { CreatedUuidEntity } from '../../../shared/entities/base-uuid.entity';
import { Alert } from '../../alerts/entities/alert.entity';
import { Incident } from './incident.entity';
import { User } from '../../users/entities/user.entity';

@Entity('incident_attachments')
export class IncidentAttachment extends CreatedUuidEntity {
  @Column({ type: 'uuid' })
  incidentId!: string;

  @ManyToOne(() => Incident, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'incident_id' })
  incident!: Relation<Incident>;

  @Column({ type: 'uuid' })
  uploadedById!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'uploaded_by_id' })
  uploadedBy!: Relation<User>;

  @Column({ type: 'uuid', nullable: true })
  sourceAlertId!: string | null;

  @ManyToOne(() => Alert, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'source_alert_id' })
  sourceAlert!: Relation<Alert> | null;

  @Column({ type: 'varchar', length: 500 })
  filePath!: string;

  @Column({ type: 'varchar', length: 255 })
  originalName!: string;

  @Column({ type: 'integer' })
  fileSize!: number;

  @Column({ type: 'varchar', length: 100 })
  mimeType!: string;
}
