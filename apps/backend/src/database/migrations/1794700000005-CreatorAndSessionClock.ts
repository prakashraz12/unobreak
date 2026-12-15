import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatorAndSessionClock1794700000005 implements MigrationInterface {
  name = 'CreatorAndSessionClock1794700000005';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "match" ADD "creatorId" integer`);
    await queryRunner.query(
      `ALTER TABLE "game_sessions" ADD "startedAt" TIMESTAMP WITH TIME ZONE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "game_sessions" DROP COLUMN "startedAt"`,
    );
    await queryRunner.query(`ALTER TABLE "match" DROP COLUMN "creatorId"`);
  }
}
