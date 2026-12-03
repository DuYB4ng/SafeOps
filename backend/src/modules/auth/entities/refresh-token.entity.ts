import { Column, Entity, Index, Unique, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { CreatedUuidEntity } from '../../../shared/entities/base-uuid.entity';
import { User } from '../../users/entities/user.entity';

@Entity('refresh_tokens')
@Index('IDX_refresh_tokens_user', ['userId'])
@Unique('UQ_refresh_tokens_hash', ['tokenHash'])
export class RefreshToken extends CreatedUuidEntity {
  @Column({ type: 'uuid' })
  userId!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id' })
  user!: Relation<User>;

  @Column({ type: 'varchar', length: 255, select: false })
  tokenHash!: string;

  @Column({ type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ type: 'boolean', default: false })
  isRevoked!: boolean;
}
