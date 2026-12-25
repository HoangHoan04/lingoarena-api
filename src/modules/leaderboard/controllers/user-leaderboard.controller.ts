import { Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, DefController, DefGet } from '~/common/core/decorator';
import { JwtOptionalGuard } from '~/common/guards';
import { UserDto } from '~/dto';
import { LeaderboardService } from '../service/leaderboard.service';

@ApiTags('User - Leaderboard')
@DefController('leaderboard')
export class UserLeaderboardController {
  constructor(private readonly service: LeaderboardService) {}

  @UseGuards(JwtOptionalGuard)
  @DefGet('snapshots')
  @ApiOperation({ summary: 'Bảng xếp hạng snapshot hoặc live' })
  getSnapshots(
    @CurrentUser() user: UserDto | undefined,
    @Query('boardType') boardType?: string,
    @Query('period') period?: string,
    @Query('examCode') examCode?: string,
  ) {
    return this.service.getSnapshots(boardType, period, examCode, user?.id);
  }
}
