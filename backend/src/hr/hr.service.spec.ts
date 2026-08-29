import { Test, TestingModule } from '@nestjs/testing';
import { HrService } from './hr.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { ConflictException, NotFoundException } from '@nestjs/common';

describe('HrService', () => {
  let service: HrService;
  let mockDb: any;
  let mockAuditService: any;

  beforeEach(async () => {
    mockAuditService = {
      logTx: jest.fn().mockResolvedValue(undefined),
    };

    mockDb = {
      execute: jest.fn(),
      select: jest.fn(),
      insert: jest.fn(),
      update: jest.fn(),
      transaction: jest.fn((cb) => cb(mockDb)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HrService,
        { provide: DRIZZLE, useValue: mockDb },
        { provide: AuditService, useValue: mockAuditService },
      ],
    }).compile();

    service = module.get<HrService>(HrService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createEmployee', () => {
    it('should throw ConflictException if employee_code exists', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ id: 'existing-id' }]),
        }),
      });

      await expect(service.createEmployee({
        employee_code: 'EMP-1',
        full_name: 'John Doe',
        role_id: 'role-id',
        monthly_base_salary: 26000,
      }, 'user-id')).rejects.toThrow(ConflictException);
    });

    it('should create employee successfully and log audit', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([]), // employee_code not exists
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{ id: 'role-id' }]), // role exists
          }),
        });

      mockDb.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([{ id: 'new-emp-id', employee_code: 'EMP-1' }]),
        }),
      });

      const res = await service.createEmployee({
        employee_code: 'EMP-1',
        full_name: 'John Doe',
        role_id: 'role-id',
        monthly_base_salary: 26000,
      }, 'user-id');

      expect(res.id).toBe('new-emp-id');
      expect(mockAuditService.logTx).toHaveBeenCalledWith(mockDb, expect.objectContaining({
        action: 'EMPLOYEE_CREATED',
        entityId: 'new-emp-id',
      }));
    });
  });

  describe('updateEmployee', () => {
    it('should update employee and log audit', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            for: jest.fn().mockResolvedValue([{ id: 'emp-id', full_name: 'Old Name' }]),
          }),
        }),
      });

      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{ id: 'emp-id', full_name: 'New Name' }]),
          }),
        }),
      });

      const res = await service.updateEmployee('emp-id', { full_name: 'New Name' }, 'user-id');
      expect(res.full_name).toBe('New Name');
      expect(mockAuditService.logTx).toHaveBeenCalledWith(mockDb, expect.objectContaining({
        action: 'EMPLOYEE_UPDATED',
        entityId: 'emp-id',
      }));
    });
  });

  describe('batchUpsertAttendance', () => {
    it('should insert or update attendance records', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([{ id: 'emp-id' }]), // employee exists
            }),
          }),
        })
        .mockReturnValueOnce({ // for the first record (existing)
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{ id: 'att-1' }]),
          }),
        })
        .mockReturnValueOnce({ // for the second record (new)
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([]),
          }),
        });

      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{ id: 'att-1', status: 'PRESENT' }]),
          }),
        }),
      });

      mockDb.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([{ id: 'att-2', status: 'ABSENT' }]),
        }),
      });

      const res = await service.batchUpsertAttendance({
        employee_id: 'emp-id',
        records: [
          { log_date: '2026-08-01', status: 'PRESENT' },
          { log_date: '2026-08-02', status: 'ABSENT' },
        ],
      }, 'user-id');

      expect(res.length).toBe(2);
      expect(mockAuditService.logTx).toHaveBeenCalledWith(mockDb, expect.objectContaining({
        action: 'ATTENDANCE_BATCH_SAVED',
      }));
    });
  });
});
