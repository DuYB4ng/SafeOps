import { MigrationInterface, QueryRunner } from 'typeorm';

export class PasswordManagement1797897600000 implements MigrationInterface {
  name = 'PasswordManagement1797897600000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`ALTER TABLE users ADD COLUMN password_version integer NOT NULL DEFAULT 0,
      ADD CONSTRAINT "CHK_users_password_version" CHECK (password_version >= 0)`);
    await runner.query(`CREATE TABLE password_reset_tokens (
      id uuid PRIMARY KEY,
      created_at timestamptz NOT NULL DEFAULT now(),
      user_id uuid NOT NULL,
      token_hash varchar(64) NOT NULL,
      expires_at timestamptz NOT NULL,
      consumed_at timestamptz NULL,
      CONSTRAINT "UQ_password_reset_user" UNIQUE (user_id),
      CONSTRAINT "UQ_password_reset_hash" UNIQUE (token_hash),
      CONSTRAINT "FK_password_reset_user" FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT
    )`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query('DROP TABLE password_reset_tokens');
    await runner.query(
      'ALTER TABLE users DROP CONSTRAINT "CHK_users_password_version", DROP COLUMN password_version',
    );
  }
}
