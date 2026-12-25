import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { configEnv } from '~/config/env';
import { UserRepo, UserSessionRepo } from '~/repositories';
import { resolveDisplayName } from './helpers';

const { JWT_SECRET } = configEnv();

/** Chỉ ghi lần hoạt động gần nhất vài phút một lần, tránh ghi ở mọi yêu cầu. */
const ACTIVITY_STEP_MS = 5 * 60000;

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly userRepo: UserRepo,
    private readonly sessionRepo: UserSessionRepo,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: JWT_SECRET,
      passReqToCallback: true,
    });
  }

  async validate(req: any, payload: { userId: string; sid?: string; isRefreshToken?: boolean }) {
    if (payload.isRefreshToken) {
      throw new UnauthorizedException('Không thể dùng refresh token để xác thực trực tiếp');
    }

    const user = await this.userRepo.findOne({
      where: { id: payload.userId, isDeleted: false },
      relations: {
        profile: true,
        userRoles: {
          role: true,
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('Không có quyền truy cập');
    }

    if (user.isDeleted === true || user.suspendedAt) {
      throw new UnauthorizedException('Tài khoản đã bị tạm khóa, vui lòng liên hệ bộ phận hỗ trợ');
    }

    if (payload.sid) await this.assertSession(payload.sid, user.id);

    const roles = user.userRoles?.map(ur => ur.role?.code).filter(Boolean) || [];
    const permissions = Array.from(
      new Set(user.userRoles?.flatMap(ur => ur.role?.permissionCodes || []) || []),
    );

    const isAdmin = Boolean(
      (user as any).isAdmin ||
      roles.some(r => {
        const upper = String(r).toUpperCase();
        return upper === 'ADMIN' || upper === 'SUPER_ADMIN' || upper === 'SUPERADMIN';
      }),
    );
    const name = resolveDisplayName(user.profile, user) || user.email;

    return {
      id: user.id,
      email: user.email,
      phone: user.phone,
      username: user.username || user.email,
      name,
      fullName: user.profile?.fullName || name,
      avatarUrl: user.profile?.avatarUrl,
      profile: user.profile,
      roles,
      permissions,
      isAdmin,
      sessionId: payload.sid,
    };
  }

  /** Phiên đã đăng xuất thì access token hết tác dụng ngay. Token cấp trước bản này không có `sid`. */
  private async assertSession(familyId: string, userId: string) {
    const session = await this.sessionRepo.findOne({
      where: { familyId, userId, isRevoked: false },
      order: { createdAt: 'DESC' },
    });
    if (!session) throw new UnauthorizedException('Phiên đăng nhập đã kết thúc');
    if (Date.now() - session.lastActivityAt.getTime() > ACTIVITY_STEP_MS) {
      await this.sessionRepo.update({ id: session.id }, { lastActivityAt: new Date() });
    }
  }
}
