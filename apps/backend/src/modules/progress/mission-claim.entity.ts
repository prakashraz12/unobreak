import { Column, Entity, ManyToOne, Unique } from 'typeorm';
import { BaseEntity } from '../../common/entity/base.entity.ts';
import { User } from '../user/user.entity.ts';

/** One claimed daily mission reward — unique per user, mission and day. */
@Entity('mission_claims')
@Unique('UQ_mission_claims_user_mission_day', ['user', 'missionId', 'day'])
export class MissionClaim extends BaseEntity {
  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  user: User;

  @Column({ type: 'varchar', length: 32 })
  missionId: string;

  /** UTC calendar day the mission belongs to (YYYY-MM-DD). */
  @Column({ type: 'date' })
  day: string;

  @Column({ type: 'int' })
  reward: number;
}
