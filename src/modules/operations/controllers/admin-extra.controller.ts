import { Body, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { CurrentUser, DefController, DefGet, DefPost } from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { UserDto } from '~/dto';
import { permissionMatrix } from '~/common/helpers/permission-matrix';
import { WritingService } from '../../ai/service';
import { ArenaService } from '../../arena/service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('')
export class AdminExtraController {
  constructor(
    private readonly arena: ArenaService,
    private readonly writing: WritingService,
  ) {}

  @DefGet('roles/permission-matrix', { summary: 'Bảng quyền theo khu vực' })
  async rolesPermissionMatrixGet() {
    return { data: await Promise.resolve(permissionMatrix()) };
  }

  @DefPost('arena/matches/:id/void', { summary: 'Hủy trận và hoàn Elo' })
  async arenaMatchesIdVoidPost(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.arena.voidMatch(id, body.reason, user) };
  }

  @DefPost('assessment/rubrics/:id/try', { summary: 'Chấm thử rubric' })
  async assessmentRubricsIdTryPost(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
  ) {
    return { data: await this.writing.tryRubric(id, String(body.text || '').slice(0, 10000)) };
  }
}
