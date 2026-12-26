import { Body, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { CurrentUser, DefController, DefPost } from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { PaginationDto, UserDto } from '~/dto';
import { FilterEnrollmentDto, GrantCourseDto, RevokeCourseDto } from '../dto';
import { CourseAccessService } from '../service';

/** Nằm dưới `billing` để cần quyền Gói và đơn hàng, không phải quyền soạn nội dung. */
@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('billing/course-enrollments')
export class AdminCourseAccessController {
  constructor(private readonly service: CourseAccessService) {}

  @DefPost('pagination', { summary: 'Người đang có quyền học khóa' })
  pagination(@Body() body: PaginationDto<FilterEnrollmentDto>) {
    return this.service.pagination(body);
  }

  @DefPost('', { summary: 'Mở khóa học cho một người' })
  async grant(@Body() dto: GrantCourseDto, @CurrentUser() user: UserDto) {
    return { data: await this.service.grant(dto, user) };
  }

  @DefPost(':id/revoke', { summary: 'Thu quyền học khóa' })
  async revoke(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RevokeCourseDto,
    @CurrentUser() user: UserDto,
  ) {
    return { data: await this.service.revoke(id, dto.reason, user) };
  }
}
