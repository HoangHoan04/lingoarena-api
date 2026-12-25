import { Body, Headers, UnauthorizedException } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'crypto';
import { DefController, DefPost } from '~/common/core/decorator';
import { BankWebhook, BillingService } from '../service';

const digest = (value: string) => createHash('sha256').update(value).digest();

@DefController('')
export class BankWebhookController {
  constructor(private readonly service: BillingService) {}

  @DefPost('bank-transfer', { summary: 'Ngân hàng báo có (SePay)' })
  async receive(@Headers('authorization') authorization: string, @Body() body: BankWebhook) {
    const secret = process.env.BANK_WEBHOOK_SECRET;
    const given = String(authorization || '').replace(/^Apikey\s+/i, '');
    if (!secret || !timingSafeEqual(digest(given), digest(secret))) {
      throw new UnauthorizedException('Sai khóa webhook');
    }
    return { success: true, ...(await this.service.receive(body)) };
  }
}
