import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1796282598004 implements MigrationInterface {
  name = 'InitialSchema1796282598004';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "units" (
      "id" uuid NOT NULL,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "deleted_at" TIMESTAMP WITH TIME ZONE,
      "name" character varying(255) NOT NULL,
      "type" character varying(20) NOT NULL,
      "status" character varying(20) NOT NULL DEFAULT 'OFFLINE',
      "area" character varying(255),
      "contact_info" character varying(255),
      "latitude" numeric(10,7),
      "longitude" numeric(10,7),
      "version" integer NOT NULL DEFAULT '1',
      CONSTRAINT "CHK_units_status" CHECK (status IN ('AVAILABLE', 'BUSY', 'OFFLINE')),
      CONSTRAINT "CHK_units_type" CHECK (type IN ('SECURITY', 'FIRE_FIGHTING', 'MEDICAL', 'TECHNICAL')),
      CONSTRAINT "PK_5a8f2f064919b587d93936cb223" PRIMARY KEY ("id")
    )`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_units_type_status" ON "units" ("type", "status") `);
    await queryRunner.query(
      `CREATE TABLE "users" (
      "id" uuid NOT NULL,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "deleted_at" TIMESTAMP WITH TIME ZONE,
      "email" character varying(255) NOT NULL,
      "password_hash" character varying(255) NOT NULL,
      "full_name" character varying(255) NOT NULL,
      "phone" character varying(20),
      "role" character varying(20) NOT NULL DEFAULT 'REPORTER',
      "unit_id" uuid,
      "is_active" boolean NOT NULL DEFAULT true,
      CONSTRAINT "CHK_users_role" CHECK (role IN ('REPORTER', 'OPERATOR', 'RESPONDER', 'COMMANDER', 'ADMIN')),
      CONSTRAINT "CHK_users_responder_unit" CHECK ((role = 'RESPONDER' AND unit_id IS NOT NULL) OR (role <> 'RESPONDER' AND unit_id IS NULL)),
      CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id")
    )`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_users_email" ON "users" ("email") WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "notifications" (
      "id" uuid NOT NULL,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "user_id" uuid NOT NULL,
      "type" character varying(30) NOT NULL,
      "title" character varying(255) NOT NULL,
      "body" text,
      "link" character varying(255),
      "is_read" boolean NOT NULL DEFAULT false,
      CONSTRAINT "CHK_notifications_type" CHECK (type IN ('ALERT_HIGH_PRIORITY', 'DISPATCH_ASSIGNED', 'DISPATCH_DECLINED', 'DISPATCH_CANCELLED', 'INCIDENT_RESOLVED', 'REPORT_UPDATED', 'SLA_BREACHED')),
      CONSTRAINT "PK_6a72c3c0f683f6462415e653c3a" PRIMARY KEY ("id")
    )`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_notifications_unread" ON "notifications" ("user_id", "created_at" DESC) WHERE is_read = false`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_notifications_user_read" ON "notifications" ("user_id", "is_read", "created_at" DESC) `,
    );
    await queryRunner.query(
      `CREATE TABLE "incident_types" (
      "id" uuid NOT NULL,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "code" character varying(50) NOT NULL,
      "name" character varying(100) NOT NULL,
      "description" text, "suggested_unit_types" jsonb NOT NULL DEFAULT '[]'::jsonb,
      "is_active" boolean NOT NULL DEFAULT true,
      "display_order" integer NOT NULL DEFAULT '0',
      CONSTRAINT "UQ_incident_types_code" UNIQUE ("code"),
      CONSTRAINT "PK_38aaf3180e89906965e94d1021b" PRIMARY KEY ("id")
    )`,
    );
    await queryRunner.query(
      `CREATE TABLE "incidents" (
      "id" uuid NOT NULL,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "deleted_at" TIMESTAMP WITH TIME ZONE,
      "code" character varying(30) NOT NULL,
      "title" character varying(255) NOT NULL,
      "description" text,
      "incident_type_id" uuid NOT NULL,
      "priority" character varying(20) NOT NULL,
      "status" character varying(20) NOT NULL DEFAULT 'NEW',
      "latitude" numeric(10,7) NOT NULL,
      "longitude" numeric(10,7) NOT NULL,
      "location_description" character varying(500),
      "reporter_id" uuid,
      "created_by_id" uuid NOT NULL,
      "confirmed_by_id" uuid,
      "resolution_note" text,
      "cancel_reason" text,
      "confirmed_at" TIMESTAMP WITH TIME ZONE,
      "first_dispatched_at" TIMESTAMP WITH TIME ZONE,
      "first_on_scene_at" TIMESTAMP WITH TIME ZONE,
      "resolved_at" TIMESTAMP WITH TIME ZONE,
      "closed_at" TIMESTAMP WITH TIME ZONE,
      "cancelled_at" TIMESTAMP WITH TIME ZONE,
      "dispatch_sla_breached_at" TIMESTAMP WITH TIME ZONE,
      "version" integer NOT NULL DEFAULT '1',
      CONSTRAINT "UQ_incidents_code" UNIQUE ("code"),
      CONSTRAINT "CHK_incidents_status" CHECK (status IN ('NEW', 'CONFIRMED', 'DISPATCHED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'CANCELLED')),
      CONSTRAINT "CHK_incidents_priority" CHECK (priority IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
      CONSTRAINT "PK_ccb34c01719889017e2246469f9" PRIMARY KEY ("id")
    )`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_incidents_sla" ON "incidents" ("status", "dispatch_sla_breached_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_incidents_type" ON "incidents" ("incident_type_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_incidents_reporter" ON "incidents" ("reporter_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_incidents_created_at" ON "incidents" ("created_at" DESC) `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_incidents_priority_status" ON "incidents" ("priority", "status") `,
    );
    await queryRunner.query(`CREATE INDEX "IDX_incidents_status" ON "incidents" ("status") `);
    await queryRunner.query(
      `CREATE TABLE "alerts" (
      "id" uuid NOT NULL,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "deleted_at" TIMESTAMP WITH TIME ZONE,
      "source" character varying(20) NOT NULL,
      "reporter_id" uuid,
      "operator_id" uuid,
      "incident_type_id" uuid,
      "priority" character varying(20),
      "description" text NOT NULL,
      "latitude" numeric(10,7) NOT NULL,
      "longitude" numeric(10,7) NOT NULL,
      "location_description" character varying(500),
      "status" character varying(20) NOT NULL DEFAULT 'NEW',
      "incident_id" uuid,
      "dismiss_reason" text,
      "received_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "handled_at" TIMESTAMP WITH TIME ZONE,
      "confirm_sla_breached_at" TIMESTAMP WITH TIME ZONE,
      CONSTRAINT "CHK_alerts_status" CHECK (status IN ('NEW', 'CONFIRMED', 'DISMISSED', 'MERGED')),
      CONSTRAINT "CHK_alerts_priority" CHECK (priority IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
      CONSTRAINT "CHK_alerts_source" CHECK (source IN ('REPORTER', 'OPERATOR', 'AUTOMATED')),
      CONSTRAINT "PK_60f895662df096bfcdfab7f4b96" PRIMARY KEY ("id")
    )`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_alerts_new_location" ON "alerts" ("incident_type_id", "latitude", "longitude", "received_at") WHERE status = 'NEW'`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_alerts_sla" ON "alerts" ("status", "confirm_sla_breached_at") `,
    );
    await queryRunner.query(`CREATE INDEX "IDX_alerts_reporter" ON "alerts" ("reporter_id") `);
    await queryRunner.query(
      `CREATE INDEX "IDX_alerts_status_received" ON "alerts" ("status", "received_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "incident_attachments" (
      "id" uuid NOT NULL,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "incident_id" uuid NOT NULL,
      "uploaded_by_id" uuid NOT NULL,
      "source_alert_id" uuid,
      "file_path" character varying(500) NOT NULL,
      "original_name" character varying(255) NOT NULL,
      "file_size" integer NOT NULL,
      "mime_type" character varying(100) NOT NULL,
      CONSTRAINT "PK_c4cdf0dc167f160d5a997fbbbd6" PRIMARY KEY ("id")
    )`,
    );
    await queryRunner.query(
      `CREATE TABLE "incident_logs" (
      "id" uuid NOT NULL,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "incident_id" uuid NOT NULL,
      "actor_id" uuid,
      "actor_type" character varying(10) NOT NULL,
      "action" character varying(50) NOT NULL,
      "from_value" text,
      "to_value" text,
      "reason" text, "metadata" jsonb,
      CONSTRAINT "CHK_incident_logs_action" CHECK (action IN ('STATUS_CHANGED', 'FIELD_UPDATED', 'PRIORITY_CHANGED', 'DISPATCH_CREATED', 'DISPATCH_STATUS_CHANGED', 'ALERT_CONFIRMED', 'ALERT_MERGED', 'ATTACHMENT_ADDED', 'REOPENED')),
      CONSTRAINT "CHK_incident_logs_actor_type" CHECK (actor_type IN ('USER', 'SYSTEM')),
      CONSTRAINT "PK_f727a033fe9430876dff0510752" PRIMARY KEY ("id")
    )`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_incident_logs_incident_created" ON "incident_logs" ("incident_id", "created_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "dispatches" (
      "id" uuid NOT NULL,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "deleted_at" TIMESTAMP WITH TIME ZONE,
      "incident_id" uuid NOT NULL,
      "unit_id" uuid NOT NULL,
      "assigned_by_id" uuid NOT NULL,
      "status" character varying(20) NOT NULL DEFAULT 'ASSIGNED',
      "instruction" text,
      "decline_reason" text,
      "cancel_reason" text,
      "result_note" text,
      "assigned_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "accepted_at" TIMESTAMP WITH TIME ZONE,
      "en_route_at" TIMESTAMP WITH TIME ZONE,
      "on_scene_at" TIMESTAMP WITH TIME ZONE,
      "done_at" TIMESTAMP WITH TIME ZONE,
      "declined_at" TIMESTAMP WITH TIME ZONE,
      "cancelled_at" TIMESTAMP WITH TIME ZONE,
      "version" integer NOT NULL DEFAULT '1',
      CONSTRAINT "CHK_dispatches_status" CHECK (status IN ('ASSIGNED', 'ACCEPTED', 'EN_ROUTE', 'ON_SCENE', 'DONE', 'DECLINED', 'CANCELLED')),
      CONSTRAINT "PK_e4f5defc12b20b66acf58f5c8b9" PRIMARY KEY ("id")
    )`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_dispatches_active_unit" ON "dispatches" ("unit_id") WHERE status IN ('ASSIGNED','ACCEPTED','EN_ROUTE','ON_SCENE')`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_dispatches_status" ON "dispatches" ("status") `);
    await queryRunner.query(
      `CREATE INDEX "IDX_dispatches_unit_status" ON "dispatches" ("unit_id", "status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_dispatches_incident" ON "dispatches" ("incident_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "dispatch_attachments" (
      "id" uuid NOT NULL,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "dispatch_id" uuid NOT NULL,
      "uploaded_by_id" uuid NOT NULL,
      "file_path" character varying(500) NOT NULL,
      "original_name" character varying(255) NOT NULL,
      "file_size" integer NOT NULL,
      "mime_type" character varying(100) NOT NULL,
      CONSTRAINT "CHK_dispatch_attachments_size" CHECK (file_size > 0 AND file_size <= 5242880),
      CONSTRAINT "PK_0ce2ae399da7201602e9f5509c4" PRIMARY KEY ("id")
    )`,
    );
    await queryRunner.query(
      `CREATE TABLE "refresh_tokens" (
      "id" uuid NOT NULL,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "user_id" uuid NOT NULL,
      "token_hash" character varying(255) NOT NULL,
      "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
      "is_revoked" boolean NOT NULL DEFAULT false,
      CONSTRAINT "UQ_refresh_tokens_hash" UNIQUE ("token_hash"),
      CONSTRAINT "PK_7d8bee0204106019488c4c50ffa" PRIMARY KEY ("id")
    )`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_refresh_tokens_user" ON "refresh_tokens" ("user_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "alert_attachments" (
      "id" uuid NOT NULL,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "alert_id" uuid NOT NULL,
      "file_path" character varying(500) NOT NULL,
      "original_name" character varying(255) NOT NULL,
      "file_size" integer NOT NULL,
      "mime_type" character varying(100) NOT NULL,
      CONSTRAINT "CHK_alert_attachments_size" CHECK (file_size > 0 AND file_size <= 5242880),
      CONSTRAINT "PK_9776791884bb6ef44deca7b7fe8" PRIMARY KEY ("id")
    )`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD CONSTRAINT "FK_b94ecc6be926a5d23aa7791ec8a"
        FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" ADD CONSTRAINT "FK_9a8a82462cab47c73d25f49261f"
        FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "incidents" ADD CONSTRAINT "FK_a3bfa1c303d5bcc5842c7d8922e"
        FOREIGN KEY ("incident_type_id") REFERENCES "incident_types"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "incidents" ADD CONSTRAINT "FK_997933e2e9897cd680e453805ca"
        FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "incidents" ADD CONSTRAINT "FK_2d5d5c09a9903f4bd1728c8067a"
        FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "incidents" ADD CONSTRAINT "FK_2eb7caff5f2eae99a7c2931d6b6"
        FOREIGN KEY ("confirmed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "alerts" ADD CONSTRAINT "FK_65584a1b1779a39e6a4a361e79c"
        FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "alerts" ADD CONSTRAINT "FK_4cc716e143076adf9b5bdc646cd"
        FOREIGN KEY ("operator_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "alerts" ADD CONSTRAINT "FK_80b3c5354fd3707353621d150e6"
        FOREIGN KEY ("incident_type_id") REFERENCES "incident_types"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "alerts" ADD CONSTRAINT "FK_6e15df0968c2ca8649f2cdeb22b"
        FOREIGN KEY ("incident_id") REFERENCES "incidents"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "incident_attachments" ADD CONSTRAINT "FK_83caa236f28b5bdd35322bf4446"
        FOREIGN KEY ("incident_id") REFERENCES "incidents"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "incident_attachments" ADD CONSTRAINT "FK_2b760af83437df5f9cd9739a896"
        FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "incident_attachments" ADD CONSTRAINT "FK_3ca31b78c65efc6e4c233a61b9d"
        FOREIGN KEY ("source_alert_id") REFERENCES "alerts"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "incident_logs" ADD CONSTRAINT "FK_93068cc13e2bd3f86b3bf7d823c"
        FOREIGN KEY ("incident_id") REFERENCES "incidents"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "incident_logs" ADD CONSTRAINT "FK_9edf17a697c012180e0c2c55d31"
        FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "dispatches" ADD CONSTRAINT "FK_b9b70e0b5c4566d9c038e604a7c"
        FOREIGN KEY ("incident_id") REFERENCES "incidents"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "dispatches" ADD CONSTRAINT "FK_4b9950a7054fe6df5191d53c8f8"
        FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "dispatches" ADD CONSTRAINT "FK_b238b6d4f8401f4c024aa37b9ea"
        FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "dispatch_attachments" ADD CONSTRAINT "FK_02b7ba5c31a8588f1834dce1049"
        FOREIGN KEY ("dispatch_id") REFERENCES "dispatches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "dispatch_attachments" ADD CONSTRAINT "FK_56ea2595917c9f0236bf75f72c0"
        FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "refresh_tokens" ADD CONSTRAINT "FK_3ddc983c5f7bcf132fd8732c3f4"
        FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "alert_attachments" ADD CONSTRAINT "FK_96a54289a38cd0599cf8d126f05"
        FOREIGN KEY ("alert_id") REFERENCES "alerts"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(`
            CREATE FUNCTION reject_incident_log_mutation() RETURNS trigger
            LANGUAGE plpgsql AS $$
            BEGIN
                RAISE EXCEPTION 'Incident logs are append-only' USING ERRCODE = '55000';
            END;
            $$
        `);
    await queryRunner.query(`
            CREATE TRIGGER incident_logs_append_only
            BEFORE UPDATE OR DELETE OR TRUNCATE ON incident_logs
            FOR EACH STATEMENT EXECUTE FUNCTION reject_incident_log_mutation()
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TRIGGER incident_logs_append_only ON incident_logs`);
    await queryRunner.query(`DROP FUNCTION reject_incident_log_mutation()`);
    await queryRunner.query(
      `ALTER TABLE "alert_attachments" DROP CONSTRAINT "FK_96a54289a38cd0599cf8d126f05"`,
    );
    await queryRunner.query(
      `ALTER TABLE "refresh_tokens" DROP CONSTRAINT "FK_3ddc983c5f7bcf132fd8732c3f4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "dispatch_attachments" DROP CONSTRAINT "FK_56ea2595917c9f0236bf75f72c0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "dispatch_attachments" DROP CONSTRAINT "FK_02b7ba5c31a8588f1834dce1049"`,
    );
    await queryRunner.query(
      `ALTER TABLE "dispatches" DROP CONSTRAINT "FK_b238b6d4f8401f4c024aa37b9ea"`,
    );
    await queryRunner.query(
      `ALTER TABLE "dispatches" DROP CONSTRAINT "FK_4b9950a7054fe6df5191d53c8f8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "dispatches" DROP CONSTRAINT "FK_b9b70e0b5c4566d9c038e604a7c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "incident_logs" DROP CONSTRAINT "FK_9edf17a697c012180e0c2c55d31"`,
    );
    await queryRunner.query(
      `ALTER TABLE "incident_logs" DROP CONSTRAINT "FK_93068cc13e2bd3f86b3bf7d823c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "incident_attachments" DROP CONSTRAINT "FK_3ca31b78c65efc6e4c233a61b9d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "incident_attachments" DROP CONSTRAINT "FK_2b760af83437df5f9cd9739a896"`,
    );
    await queryRunner.query(
      `ALTER TABLE "incident_attachments" DROP CONSTRAINT "FK_83caa236f28b5bdd35322bf4446"`,
    );
    await queryRunner.query(
      `ALTER TABLE "alerts" DROP CONSTRAINT "FK_6e15df0968c2ca8649f2cdeb22b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "alerts" DROP CONSTRAINT "FK_80b3c5354fd3707353621d150e6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "alerts" DROP CONSTRAINT "FK_4cc716e143076adf9b5bdc646cd"`,
    );
    await queryRunner.query(
      `ALTER TABLE "alerts" DROP CONSTRAINT "FK_65584a1b1779a39e6a4a361e79c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "incidents" DROP CONSTRAINT "FK_2eb7caff5f2eae99a7c2931d6b6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "incidents" DROP CONSTRAINT "FK_2d5d5c09a9903f4bd1728c8067a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "incidents" DROP CONSTRAINT "FK_997933e2e9897cd680e453805ca"`,
    );
    await queryRunner.query(
      `ALTER TABLE "incidents" DROP CONSTRAINT "FK_a3bfa1c303d5bcc5842c7d8922e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" DROP CONSTRAINT "FK_9a8a82462cab47c73d25f49261f"`,
    );
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT "FK_b94ecc6be926a5d23aa7791ec8a"`);
    await queryRunner.query(`DROP TABLE "alert_attachments"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_refresh_tokens_user"`);
    await queryRunner.query(`DROP TABLE "refresh_tokens"`);
    await queryRunner.query(`DROP TABLE "dispatch_attachments"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_dispatches_incident"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_dispatches_unit_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_dispatches_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_dispatches_active_unit"`);
    await queryRunner.query(`DROP TABLE "dispatches"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_incident_logs_incident_created"`);
    await queryRunner.query(`DROP TABLE "incident_logs"`);
    await queryRunner.query(`DROP TABLE "incident_attachments"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_alerts_status_received"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_alerts_reporter"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_alerts_sla"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_alerts_new_location"`);
    await queryRunner.query(`DROP TABLE "alerts"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_incidents_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_incidents_priority_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_incidents_created_at"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_incidents_reporter"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_incidents_type"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_incidents_sla"`);
    await queryRunner.query(`DROP TABLE "incidents"`);
    await queryRunner.query(`DROP TABLE "incident_types"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_notifications_user_read"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_notifications_unread"`);
    await queryRunner.query(`DROP TABLE "notifications"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_users_email"`);
    await queryRunner.query(`DROP TABLE "users"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_units_type_status"`);
    await queryRunner.query(`DROP TABLE "units"`);
  }
}
