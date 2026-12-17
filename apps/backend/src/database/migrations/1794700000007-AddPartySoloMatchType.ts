import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPartySoloMatchType1794700000007 implements MigrationInterface {
  name = 'AddPartySoloMatchType1794700000007';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."match_type_enum" ADD VALUE IF NOT EXISTS 'PARTY_SOLO'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Postgres cannot drop an enum value; retire any rows that use it so
    // the code that no longer knows the type never loads them.
    await queryRunner.query(
      `UPDATE "match" SET "type" = 'PRIVATE_ROOM' WHERE "type" = 'PARTY_SOLO'`,
    );
  }
}
