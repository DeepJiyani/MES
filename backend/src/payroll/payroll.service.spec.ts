import { Test, TestingModule } from '@nestjs/testing';
import { PayrollService } from './payroll.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { ConflictException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';

describe('PayrollService', () => {
  let service: PayrollService;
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
        PayrollService,
        { provide: DRIZZLE, useValue: mockDb },
        { provide: AuditService, useValue: mockAuditService },
      ],
    }).compile();

    service = module.get<PayrollService>(PayrollService);
  });

  describe('calculatePayroll', () => {
    it('should calculate and insert DRAFT payroll properly', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([{ id: 'emp-id', monthly_base_salary: '26000' }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([]), // no existing payroll
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([ // 13 present, 13 absent
              { status: 'PRESENT' }, { status: 'PRESENT' }, { status: 'PRESENT' }, { status: 'PRESENT' }, { status: 'PRESENT' }, { status: 'PRESENT' }, { status: 'PRESENT' },
              { status: 'PRESENT' }, { status: 'PRESENT' }, { status: 'PRESENT' }, { status: 'PRESENT' }, { status: 'PRESENT' }, { status: 'PRESENT' },
              { status: 'ABSENT' }, { status: 'ABSENT' }
            ]),
          }),
        });

      mockDb.insert.mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([{ id: 'pay-1', net_salary: '13000' }]),
        }),
      });

      const res = await service.calculatePayroll({
        employee_id: 'emp-id',
        payroll_month: '2026-08-01',
        deductions: 0,
      }, 'user-id');

      expect(res.id).toBe('pay-1');
      expect(mockDb.insert).toHaveBeenCalledWith(expect.anything());
    });

    it('should reject calculation if existing payroll is FINAL', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([{ id: 'emp-id' }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([{ id: 'pay-1', status: 'FINAL' }]), // existing FINAL
            }),
          }),
        });

      await expect(service.calculatePayroll({
        employee_id: 'emp-id',
        payroll_month: '2026-08-01',
      }, 'user-id')).rejects.toThrow(ConflictException);
    });

    it('should throw UnprocessableEntityException if deductions > gross', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([{ id: 'emp-id', monthly_base_salary: '26000' }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{ status: 'PRESENT' }]), // 1 present
          }),
        });

      await expect(service.calculatePayroll({
        employee_id: 'emp-id',
        payroll_month: '2026-08-01',
        deductions: 2000, // gross will be 1000, deductions 2000 -> net < 0
      }, 'user-id')).rejects.toThrow(UnprocessableEntityException);
    });
  });

  describe('updatePayrollStatus', () => {
    it('should transition DRAFT to FINAL', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            for: jest.fn().mockResolvedValue([{ id: 'pay-1', status: 'DRAFT' }]),
          }),
        }),
      });

      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{ id: 'pay-1', status: 'FINAL' }]),
          }),
        }),
      });

      const res = await service.updatePayrollStatus('pay-1', { status: 'FINAL' }, 'user-id');
      expect(res.status).toBe('FINAL');
    });

    it('should reject PAID to DRAFT', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            for: jest.fn().mockResolvedValue([{ id: 'pay-1', status: 'PAID' }]),
          }),
        }),
      });

      await expect(service.updatePayrollStatus('pay-1', { status: 'FINAL' as any }, 'user-id')).rejects.toThrow(ConflictException);
    });
  });
});
