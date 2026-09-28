import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { ForbiddenException, NotFoundException } from '@nestjs/common';

describe('UsersService', () => {
  let service: UsersService;
  let mockDb: any;
  let mockAuditService: any;

  beforeEach(async () => {
    mockDb = {
      select: jest.fn().mockReturnThis(),
      from: jest.fn().mockReturnThis(),
      leftJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      for: jest.fn(),
      insert: jest.fn().mockReturnThis(),
      values: jest.fn().mockReturnThis(),
      returning: jest.fn(),
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      transaction: jest.fn((cb) => cb(mockDb)),
    };

    mockAuditService = {
      log: jest.fn().mockResolvedValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: DRIZZLE, useValue: mockDb },
        { provide: AuditService, useValue: mockAuditService },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  describe('update - Last Mill Master Protection', () => {
    it('should reject deactivation of last active Mill Master (Test 14 & 15)', async () => {
      // Mock finding target user who is MILL_MASTER
      mockDb.for.mockResolvedValueOnce([
        { id: 'u1', username: 'master1', role: 'MILL_MASTER', role_id: 'r1', is_active: true, employee_id: 'e1' },
      ]);
      // activeMillMasters query ends at .where()
      mockDb.where
        .mockReturnValueOnce(mockDb) // first where() in find target user -> returns mockDb so .for() can be called
        .mockResolvedValueOnce([{ count: 0 }]); // second where() in count query -> resolves [{ count: 0 }]

      await expect(service.update('u1', { is_active: false }, 'admin_id')).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should allow deactivation if another active Mill Master exists', async () => {
      mockDb.for.mockResolvedValueOnce([
        { id: 'u1', username: 'master1', role: 'MILL_MASTER', role_id: 'r1', is_active: true, employee_id: 'e1' },
      ]);
      mockDb.where
        .mockReturnValueOnce(mockDb) // first where() -> mockDb
        .mockResolvedValueOnce([{ count: 1 }]); // second where() -> [{ count: 1 }]
      mockDb.returning.mockResolvedValueOnce([{ id: 'u1', username: 'master1' }]);

      const result = await service.update('u1', { is_active: false }, 'admin_id');
      expect(result).toBeDefined();
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'USER_DEACTIVATED' }),
      );
    });
  });

  describe('updateProfile', () => {
    it('should only update allowed profile fields and audit change', async () => {
      mockDb.returning.mockResolvedValueOnce([{ id: 'u2', username: 'clerk' }]);

      const res = await service.updateProfile('u2', { email: 'new@clerk.com' }, 'u2');
      expect(res).toBeDefined();
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'PROFILE_UPDATED', entityId: 'u2' }),
      );
    });
  });
});
