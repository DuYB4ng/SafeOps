import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { UserRole } from '../../../common/enums';
import { BaseUuidEntity } from '../../../shared/entities/base-uuid.entity';
import { Unit } from '../../units/entities/unit.entity';

@Entity('users')
@Index('UQ_users_email', ['email'], { unique: true, where: 'deleted_at IS NULL' })
@Index('UQ_users_google_subject', ['googleSubject'], { unique: true })
@Check(
  'CHK_users_responder_unit',
  "(role = 'RESPONDER' AND unit_id IS NOT NULL) OR (role <> 'RESPONDER' AND unit_id IS NULL)",
)
@Check('CHK_users_role', "role IN ('REPORTER', 'OPERATOR', 'RESPONDER', 'COMMANDER', 'ADMIN')")
@Check('CHK_users_password_version', 'password_version >= 0')
export class User extends BaseUuidEntity {
  @Column({ type: 'varchar', length: 255 })
  email!: string;

  @Column({ type: 'varchar', length: 255, nullable: true, select: false })
  googleSubject!: string | null;

  @Column({ type: 'varchar', length: 255, select: false })
  passwordHash!: string;

  @Column({ type: 'integer', default: 0, select: false })
  passwordVersion!: number;

  @Column({ type: 'varchar', length: 255 })
  fullName!: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  phone!: string | null;

  @Column({ type: 'varchar', length: 20, default: UserRole.REPORTER })
  role!: UserRole;

  @Column({ type: 'uuid', nullable: true })
  unitId!: string | null;

  @ManyToOne(() => Unit, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'unit_id' })
  unit!: Relation<Unit> | null;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;
}
