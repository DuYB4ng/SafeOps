import { Column, Entity, JoinColumn, ManyToOne, Unique, type Relation } from 'typeorm';
import { CreatedUuidEntity } from '../../../shared/entities/base-uuid.entity';
import { User } from '../../users/entities/user.entity';

@Entity('password_reset_tokens')
@Unique('UQ_password_reset_user', ['userId'])
@Unique('UQ_password_reset_hash', ['tokenHash'])
export class PasswordResetToken extends CreatedUuidEntity {
  @Column({ type: 'uuid' })
  userId!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT', nullable: false })
  @JoinColumn({ name: 'user_id', foreignKeyConstraintName: 'FK_password_reset_user' })
  user!: Relation<User>;

  @Column({ type: 'varchar', length: 64, select: false })
  tokenHash!: string;

  @Column({ type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  consumedAt!: Date | null;
}
