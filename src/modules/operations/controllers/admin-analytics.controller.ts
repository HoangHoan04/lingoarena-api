import { Query, UseGuards } from '@nestjs/common';
import { DefController, DefGet } from '~/common/core/decorator';
import { JwtAuthGuard, PermissionGuard } from '~/common/guards';
import { AnalyticsService } from '../service';

@UseGuards(JwtAuthGuard, PermissionGuard)
@DefController('')
export class AdminAnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @DefGet('dashboard/summary', { summary: 'Số liệu tổng quan' })
  async dashboardSummaryGet() {
    return { data: await this.analytics.summary() };
  }

  @DefGet('analytics', { summary: 'Giữ chân và phễu người mới' })
  async analyticsGet(@Query('days') days?: string) {
    return { data: await this.analytics.analytics(days) };
  }
}
