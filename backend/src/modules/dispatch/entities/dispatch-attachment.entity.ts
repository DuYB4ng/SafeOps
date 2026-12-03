import { Check, Column, Entity, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { CreatedUuidEntity } from '../../../shared/entities/base-uuid.entity';
import { Dispatch } from './dispatch.entity';
import { User } from '../../users/entities/user.entity';

@Entity('dispatch_attachments')
@Check('CHK_dispatch_attachments_size', 'file_size > 0 AND file_size <= 5242880')
export class DispatchAttachment extends CreatedUuidEntity {
  @Column({ type: 'uuid' })
  dispatchId!: string;

  @ManyToOne(() => Dispatch, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'dispatch_id' })
  dispatch!: Relation<Dispatch>;

  @Column({ type: 'uuid' })
  uploadedById!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'uploaded_by_id' })
  uploadedBy!: Relation<User>;

  @Column({ type: 'varchar', length: 500 })
  filePath!: string;

  @Column({ type: 'varchar', length: 255 })
  originalName!: string;

  @Column({ type: 'integer' })
  fileSize!: number;

  @Column({ type: 'varchar', length: 100 })
  mimeType!: string;
}
