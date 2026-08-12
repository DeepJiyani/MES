import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { REDIS_CLIENT } from '../redis/redis.module';
import { AuditService } from '../audit/audit.service';
import * as argon2 from 'argon2';

describe('AuthService', () => {
  let service: AuthService;
  let jwtService: JwtService;
  let mockDb: any;
  let mockRedis: any;
  let mockAuditService: any;

  beforeEach(async () => {
    mockDb = {
      select: jest.fn().mockReturnThis(),
      from: jest.fn().mockReturnThis(),
      leftJoin: jest.fn().mockReturnThis(),
      where: jest.fn(),
    };

    mockRedis = {
      set: jest.fn().mockResolvedValue('OK'),
      get: jest.fn(),
      del: jest.fn().mockResolvedValue(1),
    };

    mockAuditService = {
      log: jest.fn().mockResolvedValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: JwtService,
          useValue: {
            sign: jest.fn().mockReturnValue('mock_token'),
            verify: jest.fn(),
          },
        },
        { provide: DRIZZLE, useValue: mockDb },
        { provide: REDIS_CLIENT, useValue: mockRedis },
        { provide: AuditService, useValue: mockAuditService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    jwtService = module.get<JwtService>(JwtService);
  });

  describe('validateUser', () => {
    it('should validate valid credentials successfully (Test 1)', async () => {
      const hash = await argon2.hash('password123');
      mockDb.where.mockResolvedValueOnce([
        { id: 'u1', username: 'john', password_hash: hash, is_active: true, roleCode: 'MILL_MASTER' },
      ]);

      const result = await service.validateUser({ username: 'john', password: 'password123' });
      expect(result).toBeDefined();
      expect(result.username).toBe('john');
      expect(result.roleCode).toBe('MILL_MASTER');
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'LOGIN_SUCCESS', result: 'SUCCESS' })
      );
    });

    it('should fail on invalid password (Test 2)', async () => {
      const hash = await argon2.hash('correctpass');
      mockDb.where.mockResolvedValueOnce([
        { id: 'u1', username: 'john', password_hash: hash, is_active: true, roleCode: 'MILL_MASTER' },
      ]);

      await expect(
        service.validateUser({ username: 'john', password: 'wrongpassword' })
      ).rejects.toThrow(UnauthorizedException);

      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'LOGIN_FAILED', result: 'FAILED' })
      );
    });

    it('should fail on nonexistent user (Test 3)', async () => {
      mockDb.where.mockResolvedValueOnce([]);

      await expect(
        service.validateUser({ username: 'nonexistent', password: 'password123' })
      ).rejects.toThrow(UnauthorizedException);

      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'LOGIN_FAILED', result: 'FAILED' })
      );
    });

    it('should fail on inactive user (Test 4)', async () => {
      const hash = await argon2.hash('password123');
      mockDb.where.mockResolvedValueOnce([
        { id: 'u1', username: 'john', password_hash: hash, is_active: false, roleCode: 'GATE_CLERK' },
      ]);

      await expect(
        service.validateUser({ username: 'john', password: 'password123' })
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('refresh', () => {
    it('should refresh tokens when presented with valid refresh token (Test 7)', async () => {
      (jwtService.verify as jest.Mock).mockReturnValueOnce({ sub: 'u1', username: 'john', role: 'MILL_MASTER', token_type: 'refresh' });
      mockRedis.get.mockResolvedValueOnce('valid_refresh_token');

      const res = await service.refresh('valid_refresh_token');
      expect(res.access_token).toBe('mock_token');
      expect(res.refresh_token).toBe('mock_token');
      expect(mockRedis.set).toHaveBeenCalled();
    });

    it('should reject access token presented as refresh token (Test 18)', async () => {
      (jwtService.verify as jest.Mock).mockReturnValueOnce({ sub: 'u1', username: 'john', role: 'MILL_MASTER', token_type: 'access' });

      await expect(service.refresh('access_token_here')).rejects.toThrow(UnauthorizedException);
    });

    it('should reject revoked or non-matching refresh token', async () => {
      (jwtService.verify as jest.Mock).mockReturnValueOnce({ sub: 'u1', username: 'john', role: 'MILL_MASTER', token_type: 'refresh' });
      mockRedis.get.mockResolvedValueOnce('different_refresh_token');

      await expect(service.refresh('old_token')).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('logout', () => {
    it('should invalidate refresh token in redis on logout', async () => {
      await service.logout('u1');
      expect(mockRedis.del).toHaveBeenCalledWith('refresh_token:u1');
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'LOGOUT', userId: 'u1' })
      );
    });
  });
});
