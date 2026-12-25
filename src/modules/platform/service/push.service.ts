import { Inject, Injectable } from '@nestjs/common';
import { createPrivateKey, KeyObject, sign } from 'crypto';
import { DataSource } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { BusinessException } from '~/common/systems/exceptions';
import { PushSubscriptionEntity } from '~/entities';

/** Máy chủ push của các trình duyệt. Chặn mọi địa chỉ khác để API không bị dùng gọi nội bộ. */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /(^|\.)push\.services\.mozilla\.com$/,
  /(^|\.)push\.apple\.com$/,
  /(^|\.)notify\.windows\.com$/,
];
const base64url = (value: string | Buffer) => Buffer.from(value).toString('base64url');

/**
 * Web Push theo VAPID (RFC 8292), gửi tín hiệu không kèm nội dung: service worker nhận xong
 * tự gọi API lấy thông báo mới nhất. Nhờ vậy không cần mã hóa payload hay thư viện ngoài.
 */
@Injectable()
export class PushService {
  readonly publicKey: string | null = process.env.VAPID_PUBLIC_KEY || null;
  private readonly privateKey?: KeyObject;

  constructor(@Inject(DATA_SOURCE) private readonly ds: DataSource) {
    const secret = process.env.VAPID_PRIVATE_KEY;
    if (!this.publicKey || !secret) {
      this.publicKey = null;
      return;
    }
    const point = Buffer.from(this.publicKey, 'base64url');
    this.privateKey = createPrivateKey({
      format: 'jwk',
      key: {
        kty: 'EC',
        crv: 'P-256',
        d: secret,
        x: base64url(point.subarray(1, 33)),
        y: base64url(point.subarray(33, 65)),
      },
    });
  }

  private assertEndpoint(endpoint: string): URL {
    let url: URL;
    try {
      url = new URL(endpoint);
    } catch {
      throw new BusinessException('Đăng ký thông báo không hợp lệ');
    }
    if (url.protocol !== 'https:' || !PUSH_HOSTS.some(rx => rx.test(url.hostname))) {
      throw new BusinessException('Đăng ký thông báo không hợp lệ');
    }
    return url;
  }

  async subscribe(userId: string, body: { endpoint: string; keys?: Record<string, string> }) {
    this.assertEndpoint(body.endpoint);
    await this.ds
      .getRepository(PushSubscriptionEntity)
      .upsert({ userId, endpoint: body.endpoint, keys: body.keys, createdBy: userId }, [
        'endpoint',
      ]);
  }

  async unsubscribe(userId: string, endpoint: string) {
    await this.ds.getRepository(PushSubscriptionEntity).delete({ userId, endpoint });
  }

  private token(audience: string): string {
    const header = base64url(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
    const claims = base64url(
      JSON.stringify({
        aud: audience,
        exp: Math.floor(Date.now() / 1000) + 12 * 3600,
        sub: process.env.VAPID_SUBJECT || process.env.CUSTOMER_URL || 'https://lingoarena.vn',
      }),
    );
    const signature = sign('sha256', Buffer.from(`${header}.${claims}`), {
      key: this.privateKey,
      dsaEncoding: 'ieee-p1363',
    });
    return `${header}.${claims}.${base64url(signature)}`;
  }

  /** Lỗi gửi push không bao giờ làm hỏng nghiệp vụ gọi nó. */
  async sendToUser(userId: string): Promise<void> {
    if (!this.privateKey) return;
    try {
      const repo = this.ds.getRepository(PushSubscriptionEntity);
      for (const item of await repo.findBy({ userId })) {
        const url = this.assertEndpoint(item.endpoint);
        const response = await fetch(url, {
          method: 'POST',
          redirect: 'error',
          headers: {
            TTL: '86400',
            Authorization: `vapid t=${this.token(url.origin)}, k=${this.publicKey}`,
          },
          signal: AbortSignal.timeout(10000),
        });
        if (response.status === 404 || response.status === 410) await repo.delete({ id: item.id });
      }
    } catch (error: any) {
      console.warn(`[push] không gửi được: ${error?.message || error}`);
    }
  }
}
