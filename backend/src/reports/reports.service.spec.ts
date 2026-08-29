import { Test, TestingModule } from '@nestjs/testing';
import { ReportsService } from './reports.service';
import { DRIZZLE } from '../drizzle/drizzle.module';

describe('ReportsService', () => {
  let service: ReportsService;
  let mockDb: any;

  beforeEach(async () => {
    mockDb = {
      select: jest.fn().mockImplementation(() => {
        return {
          from: jest.fn().mockImplementation((tableObj) => {
            return {
              where: jest.fn().mockImplementation(() => {
                if (tableObj && tableObj.outward_bill_id !== undefined) {
                  // It's outward_bills
                  return [
                    { calculated_margin_amount: '1000.50' },
                    { calculated_margin_amount: '2000.00' }
                  ];
                } else if (tableObj && tableObj.payroll_month !== undefined) {
                  // It's payroll
                  return [
                    { net_salary: '1500.00', status: 'FINAL' },
                    { net_salary: '500.25', status: 'PAID' }
                  ];
                }
                return [];
              }),
            };
          }),
        };
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReportsService,
        { provide: DRIZZLE, useValue: mockDb },
      ],
    }).compile();

    service = module.get<ReportsService>(ReportsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getPnlReport', () => {
    it('should aggregate PnL correctly', async () => {
      const res = await service.getPnlReport('2026-08');
      expect(res.gross_earnings).toBe(3000.50);
      expect(res.hr_cost).toBe(2000.25);
      expect(res.net_profit).toBe(1000.25);
      expect(res.bills_count).toBe(2);
      expect(res.payrolls_count).toBe(2);
    });
  });
});
