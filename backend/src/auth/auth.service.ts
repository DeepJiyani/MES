import { Injectable, UnauthorizedException, Inject } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { eq } from 'drizzle-orm';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { REDIS_CLIENT } from '../redis/redis.module';
import Redis from 'ioredis';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as securitySchema from '../drizzle/schema/security.schema';
import * as hrSchema from '../drizzle/schema/hr.schema';
import * as argon2 from 'argon2';
import { LoginDto } from './login.dto';
import { AuditService } from '../audit/audit.service';

type Schema = typeof securitySchema & typeof hrSchema;

@Injectable()
export class AuthService {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<Schema>,
    @Inject(REDIS_CLIENT) private redis: Redis,
    private jwtService: JwtService,
    private auditService: AuditService,
  ) {}

  async validateUser(loginDto: LoginDto, ipAddress?: string, deviceInfo?: string): Promise<any> {
    const { username, password } = loginDto;
    
    const userRecords = await this.db
      .select({
        id: securitySchema.users.id,
        username: securitySchema.users.username,
        password_hash: securitySchema.users.password_hash,
        is_active: securitySchema.users.is_active,
        roleCode: securitySchema.roles.code,
      })
      .from(securitySchema.users)
      .leftJoin(hrSchema.employees, eq(securitySchema.users.employee_id, hrSchema.employees.id))
      .leftJoin(securitySchema.roles, eq(hrSchema.employees.role_id, securitySchema.roles.id))
      .where(eq(securitySchema.users.username, username));

    const user = userRecords[0];

    if (!user || !user.is_active) {
      await this.auditService.log({
        action: 'LOGIN_FAILED',
        entityType: 'USER',
        newData: { username },
        ipAddress,
        deviceInfo,
        result: 'FAILED',
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    const isMatch = await argon2.verify(user.password_hash, password);
    if (!isMatch) {
      await this.auditService.log({
        userId: user.id,
        action: 'LOGIN_FAILED',
        entityType: 'USER',
        entityId: user.id,
        newData: { username },
        ipAddress,
        deviceInfo,
        result: 'FAILED',
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.auditService.log({
      userId: user.id,
      action: 'LOGIN_SUCCESS',
      entityType: 'USER',
      entityId: user.id,
      ipAddress,
      deviceInfo,
      result: 'SUCCESS',
    });

    const { password_hash, ...result } = user;
    return result;
  }

  async resolveUserPermissions(userId: string, roleCode?: string): Promise<string[]> {
    try {
      if (roleCode === 'MILL_MASTER') {
        const allPerms = await this.db.select({ code: securitySchema.permissions.code }).from(securitySchema.permissions);
        return Array.from(new Set(allPerms.map((p) => p.code)));
      }

      // Check if user has explicit customized permissions
      const userPerms = await this.db
        .select({ code: securitySchema.permissions.code })
        .from(securitySchema.user_permissions)
        .innerJoin(securitySchema.permissions, eq(securitySchema.user_permissions.permission_id, securitySchema.permissions.id))
        .where(eq(securitySchema.user_permissions.user_id, userId));

      if (userPerms.length > 0) {
        return userPerms.map((p) => p.code);
      }

      // Fallback to role permissions
      const userRecords = await this.db
        .select({ roleId: hrSchema.employees.role_id })
        .from(securitySchema.users)
        .leftJoin(hrSchema.employees, eq(securitySchema.users.employee_id, hrSchema.employees.id))
        .where(eq(securitySchema.users.id, userId));

      const roleId = userRecords[0]?.roleId;
      if (roleId) {
        const rolePerms = await this.db
          .select({ code: securitySchema.permissions.code })
          .from(securitySchema.role_permissions)
          .innerJoin(securitySchema.permissions, eq(securitySchema.role_permissions.permission_id, securitySchema.permissions.id))
          .where(eq(securitySchema.role_permissions.role_id, roleId));
        return rolePerms.map((p) => p.code);
      }

      return [];
    } catch {
      return [];
    }
  }

  async login(user: any) {
    const permissions = await this.resolveUserPermissions(user.id, user.roleCode);

    const accessPayload = { username: user.username, sub: user.id, role: user.roleCode, token_type: 'access' };
    const refreshPayload = { username: user.username, sub: user.id, role: user.roleCode, token_type: 'refresh' };

    const access_token = this.jwtService.sign(accessPayload);
    const refresh_token = this.jwtService.sign(refreshPayload);

    await this.redis.set(`refresh_token:${user.id}`, refresh_token);

    return {
      access_token,
      refresh_token,
      user: {
        id: user.id,
        username: user.username,
        role: user.roleCode,
        permissions,
      },
    };
  }

  async refresh(rawRefreshToken: string) {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Refresh token is required');
    }

    let payload: any;
    try {
      payload = this.jwtService.verify(rawRefreshToken);
    } catch (e) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (payload.token_type !== 'refresh') {
      throw new UnauthorizedException('Invalid token type');
    }

    const storedToken = await this.redis.get(`refresh_token:${payload.sub}`);
    if (!storedToken || storedToken !== rawRefreshToken) {
      throw new UnauthorizedException('Refresh token revoked or invalid');
    }

    const permissions = await this.resolveUserPermissions(payload.sub, payload.role);

    const accessPayload = { username: payload.username, sub: payload.sub, role: payload.role, token_type: 'access' };
    const newRefreshPayload = { username: payload.username, sub: payload.sub, role: payload.role, token_type: 'refresh' };

    const new_access_token = this.jwtService.sign(accessPayload);
    const new_refresh_token = this.jwtService.sign(newRefreshPayload);

    await this.redis.set(`refresh_token:${payload.sub}`, new_refresh_token);

    await this.auditService.log({
      userId: payload.sub,
      action: 'TOKEN_REFRESH',
      entityType: 'USER',
      entityId: payload.sub,
      result: 'SUCCESS',
    });

    return {
      access_token: new_access_token,
      refresh_token: new_refresh_token,
      user: {
        id: payload.sub,
        username: payload.username,
        role: payload.role,
        permissions,
      },
    };
  }

  async logout(userId: string) {
    if (userId) {
      await this.redis.del(`refresh_token:${userId}`);
      await this.auditService.log({
        userId,
        action: 'LOGOUT',
        entityType: 'USER',
        entityId: userId,
        result: 'SUCCESS',
      });
    }
  }
}
