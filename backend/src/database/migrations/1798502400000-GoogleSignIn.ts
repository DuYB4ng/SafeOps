import { MigrationInterface, QueryRunner } from 'typeorm';

export class GoogleSignIn1798502400000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query('ALTER TABLE users ADD COLUMN google_subject varchar(255) NULL');
    await runner.query('CREATE UNIQUE INDEX "UQ_users_google_subject" ON users (google_subject)');
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query('DROP INDEX "UQ_users_google_subject"');
    await runner.query('ALTER TABLE users DROP COLUMN google_subject');
  }
}
