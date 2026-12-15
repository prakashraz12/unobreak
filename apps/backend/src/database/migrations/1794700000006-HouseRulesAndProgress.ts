import { MigrationInterface, QueryRunner } from 'typeorm';

export class HouseRulesAndProgress1794700000006 implements MigrationInterface {
  name = 'HouseRulesAndProgress1794700000006';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "match" ADD "houseRules" jsonb`);
    await queryRunner.query(
      `ALTER TABLE "users" ADD "rating" integer NOT NULL DEFAULT 1000`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD "coins" integer NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `CREATE TABLE "mission_claims" ("id" SERIAL NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "missionId" character varying(32) NOT NULL, "day" date NOT NULL, "reward" integer NOT NULL, "userId" integer NOT NULL, CONSTRAINT "UQ_mission_claims_user_mission_day" UNIQUE ("userId", "missionId", "day"), CONSTRAINT "PK_mission_claims" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "mission_claims" ADD CONSTRAINT "FK_mission_claims_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    // Stats, streaks and missions all look sessions up by player.
    await queryRunner.query(
      `CREATE INDEX "IDX_game_session_players_user" ON "game_session_players" ("userId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_game_sessions_finished" ON "game_sessions" ("finishedAt") WHERE "status" = 'FINISHED'`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_users_rating" ON "users" ("rating" DESC)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_users_rating"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_game_sessions_finished"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_game_session_players_user"`,
    );
    await queryRunner.query(`DROP TABLE "mission_claims"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "coins"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "rating"`);
    await queryRunner.query(`ALTER TABLE "match" DROP COLUMN "houseRules"`);
  }
}
