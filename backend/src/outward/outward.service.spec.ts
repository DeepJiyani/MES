import { Test, TestingModule } from '@nestjs/testing';
import { OutwardService } from './outward.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { PlanningGateway } from '../notifications/planning.gateway';
import { ConflictException, NotFoundException, UnprocessableEntityException, BadRequestException } from '@nestjs/common';

describe('OutwardService', () => {
  let service: OutwardService;
  let mockDb: any;
  let mockAuditService: any;
  let mockPlanningGateway: any;

  beforeEach(async () => {
    mockAuditService = {
      logTx: jest.fn().mockResolvedValue(undefined),
    };

    mockPlanningGateway = {
      emitToRoom: jest.fn(),
    };

    mockDb = {
      execute: jest.fn().mockResolvedValue([{ seq: 1 }]),
      select: jest.fn(),
      insert: jest.fn(),
      update: jest.fn(),
      transaction: jest.fn((cb) => cb(mockDb)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OutwardService,
        { provide: DRIZZLE, useValue: mockDb },
        { provide: AuditService, useValue: mockAuditService },
        { provide: PlanningGateway, useValue: mockPlanningGateway },
      ],
    }).compile();

    service = module.get<OutwardService>(OutwardService);
  });

  describe('importOutwardLots', () => {
    it('should reject empty rows array', async () => {
      await expect(service.importOutwardLots({ rows: [] }, 'user-1'))
        .rejects.toThrow(BadRequestException);
    });

    it('should reject invalid outward_date', async () => {
      await expect(service.importOutwardLots({
        rows: [{
          lot_number: 'LOT-A1',
          outward_date: 'invalid-date',
          outward_takas: 5,
          outward_meters: '500',
        }],
      }, 'user-1')).rejects.toThrow(BadRequestException);
    });

    it('should reject non-positive or non-integer takas', async () => {
      await expect(service.importOutwardLots({
        rows: [{
          lot_number: 'LOT-A1',
          outward_takas: -2,
          outward_meters: '500',
        }],
      }, 'user-1')).rejects.toThrow(BadRequestException);
    });

    it('should reject non-positive meters', async () => {
      await expect(service.importOutwardLots({
        rows: [{
          lot_number: 'LOT-A1',
          outward_takas: 2,
          outward_meters: '0',
        }],
      }, 'user-1')).rejects.toThrow(BadRequestException);
    });

    it('should reject missing lot_number', async () => {
      await expect(service.importOutwardLots({
        rows: [{
          lot_number: '   ',
          outward_takas: 2,
          outward_meters: '100',
        }],
      }, 'user-1')).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException if lot is not found', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            for: jest.fn().mockResolvedValue([]),
          }),
        }),
      });

      await expect(service.importOutwardLots({
        rows: [{
          lot_number: 'NON-EXISTENT',
          outward_takas: 2,
          outward_meters: '100',
        }],
      }, 'user-1')).rejects.toThrow(NotFoundException);
    });

    it('should allow outward takas exceeding remaining takas (takas splitting supported)', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([{
                id: 'lot-uuid-1',
                lot_id: 'LOT-A1',
                lot_number: 'LOT-A1',
                parent_lot_id: 'parent-1',
                received_takas: 10,
                total_received_meters: '1000.000',
              }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{
              total_takas: 8,
              total_meters: '800.000',
            }]),
          }),
        });

      mockDb.insert
        .mockReturnValueOnce({
          values: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{
              id: 'tx-split-1',
              lot_id: 'lot-uuid-1',
              outward_takas: 5,
              outward_meters: '200.000',
            }]),
          }),
        })
        .mockReturnValueOnce({
          values: jest.fn().mockResolvedValue([{ id: 'mov-1' }]),
        });

      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ id: 'lot-uuid-1' }]),
        }),
      });

      const res = await service.importOutwardLots({
        rows: [{
          lot_number: 'LOT-A1',
          outward_takas: 5,
          outward_meters: '200',
        }],
      }, 'user-1');

      expect(res.success).toBe(true);
      expect(res.importedCount).toBe(1);
    });

    it('should throw UnprocessableEntityException if outward meters exceeds remaining', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([{
                id: 'lot-uuid-1',
                lot_id: 'LOT-A1',
                lot_number: 'LOT-A1',
                parent_lot_id: 'parent-1',
                received_takas: 10,
                total_received_meters: '1000.000',
              }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{
              total_takas: 0,
              total_meters: '0',
            }]),
          }),
        });

      await expect(service.importOutwardLots({
        rows: [{
          lot_number: 'LOT-A1',
          outward_takas: 2,
          outward_meters: '1500.000',
        }],
      }, 'user-1')).rejects.toThrow(UnprocessableEntityException);
    });

    it('should successfully import outward transaction and set PARTIALLY_OUTWARDED', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([{
                id: 'lot-uuid-1',
                lot_id: 'LOT-A1',
                lot_number: 'LOT-A1',
                parent_lot_id: 'parent-1',
                received_takas: 10,
                total_received_meters: '1000.000',
              }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{
              total_takas: 0,
              total_meters: '0',
            }]),
          }),
        });

      mockDb.insert
        .mockReturnValueOnce({
          values: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{
              id: 'tx-1',
              lot_id: 'lot-uuid-1',
              outward_takas: 4,
              outward_meters: '400.000',
              challan_number: 'DC-001',
            }]),
          }),
        })
        .mockReturnValueOnce({
          values: jest.fn().mockResolvedValue([{ id: 'movement-1' }]),
        });

      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ id: 'lot-uuid-1' }]),
        }),
      });

      const res = await service.importOutwardLots({
        rows: [{
          lot_number: 'LOT-A1',
          outward_date: '2026-08-15',
          outward_takas: 4,
          outward_meters: '400.000',
          challan_number: 'DC-001',
          remarks: 'First partial outward',
        }],
      }, 'user-1');

      expect(res.success).toBe(true);
      expect(res.importedCount).toBe(1);
      expect(mockDb.update).toHaveBeenCalled();
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          action: 'LOT_OUTWARD_CREATED',
          entityType: 'lot_outward_transactions',
        })
      );
    });

    it('should set FULLY_OUTWARDED when all takas are outwarded', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([{
                id: 'lot-uuid-2',
                lot_id: 'LOT-A2',
                lot_number: 'LOT-A2',
                parent_lot_id: 'parent-1',
                received_takas: 6,
                total_received_meters: '600.000',
              }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{
              total_takas: 4,
              total_meters: '400.000',
            }]),
          }),
        });

      let updatedSet: any = null;
      mockDb.update.mockReturnValue({
        set: jest.fn().mockImplementation((val) => {
          updatedSet = val;
          return {
            where: jest.fn().mockResolvedValue([{ id: 'lot-uuid-2' }]),
          };
        }),
      });

      mockDb.insert
        .mockReturnValueOnce({
          values: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{
              id: 'tx-2',
              lot_id: 'lot-uuid-2',
              outward_takas: 2,
              outward_meters: '200.000',
            }]),
          }),
        })
        .mockReturnValueOnce({
          values: jest.fn().mockResolvedValue([{ id: 'movement-2' }]),
        });

      const res = await service.importOutwardLots({
        rows: [{
          lot_number: 'LOT-A2',
          outward_takas: 2,
          outward_meters: '200.000',
        }],
      }, 'user-1');

      expect(res.importedCount).toBe(1);
      expect(updatedSet?.outward_status).toBe('FULLY_OUTWARDED');
    });
  });

  describe('getOutwardTransactionsForLot', () => {
    it('should throw NotFoundException if lot not found', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

      await expect(service.getOutwardTransactionsForLot('missing-lot'))
        .rejects.toThrow(NotFoundException);
    });

    it('should return transactions and summary for a lot', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{
              id: 'lot-1',
              lot_id: 'LOT-001',
              received_takas: 10,
              total_received_meters: '1000.000',
              outward_status: 'PARTIALLY_OUTWARDED',
            }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockResolvedValue([
                { id: 'tx-1', outward_takas: 4, outward_meters: '400.000', outward_date: '2026-08-01' },
                { id: 'tx-2', outward_takas: 3, outward_meters: '300.000', outward_date: '2026-08-05' },
              ]),
            }),
          }),
        });

      const res = await service.getOutwardTransactionsForLot('lot-1');
      expect(res.lot.id).toBe('lot-1');
      expect(res.transactions.length).toBe(2);
      expect(res.summary.outward_takas).toBe(7);
      expect(res.summary.remaining_takas).toBe(3);
      expect(res.summary.outward_meters).toBe('700.000');
      expect(res.summary.remaining_meters).toBe('300.000');
    });

    it('should correctly persist 250m outward entry and reflect it in the remaining balance calculation (Received - Outwarded)', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{
              id: 'lot-250',
              lot_id: 'LOT-250',
              received_takas: 10,
              total_received_meters: '1000.000',
              outward_status: 'PARTIALLY_OUTWARDED',
            }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockResolvedValue([
                { id: 'tx-250', outward_takas: 3, outward_meters: '250.000', outward_date: '2026-09-21' },
              ]),
            }),
          }),
        });

      const res = await service.getOutwardTransactionsForLot('lot-250');
      expect(res.lot.id).toBe('lot-250');
      expect(res.transactions.length).toBe(1);
      expect(res.summary.outward_takas).toBe(3);
      expect(res.summary.remaining_takas).toBe(7);
      expect(res.summary.outward_meters).toBe('250.000');
      // Proves: Next balance correctly becomes Received meters (1000) - Outwarded meters (250) = 750
      expect(res.summary.remaining_meters).toBe('750.000');
    });

    it('Case 1: 10 takas / 1000m -> enter 500m, Takas blank -> remaining 10 takas / 500m (PARTIALLY_OUTWARDED)', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([{
                id: 'lot-case1',
                lot_id: 'LOT-C1',
                lot_number: 'LOT-C1',
                parent_lot_id: 'parent-1',
                received_takas: 10,
                total_received_meters: '1000.000',
              }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{
              total_takas: 0,
              total_meters: '0',
            }]),
          }),
        });

      let insertedTxValues: any = null;
      mockDb.insert
        .mockReturnValueOnce({
          values: jest.fn().mockImplementation((val) => {
            insertedTxValues = val;
            return {
              returning: jest.fn().mockResolvedValue([{
                id: 'tx-case1',
                lot_id: 'lot-case1',
                outward_takas: 0,
                outward_meters: '500.000',
              }]),
            };
          }),
        })
        .mockReturnValueOnce({
          values: jest.fn().mockResolvedValue([{ id: 'movement-case1' }]),
        });

      let updatedSet: any = null;
      mockDb.update.mockReturnValue({
        set: jest.fn().mockImplementation((val) => {
          updatedSet = val;
          return {
            where: jest.fn().mockResolvedValue([{ id: 'lot-case1' }]),
          };
        }),
      });

      // Submit with outward_takas omitted / 0
      const res = await service.importOutwardLots({
        rows: [{
          lot_number: 'LOT-C1',
          outward_meters: '500.000',
        }],
      }, 'user-1');

      expect(res.success).toBe(true);
      // Verify outward_takas stored is 0 (meters-only outward)
      expect(insertedTxValues.outward_takas).toBe(0);
      expect(insertedTxValues.outward_meters).toBe('500.000');
      // Verify status is PARTIALLY_OUTWARDED
      expect(updatedSet?.outward_status).toBe('PARTIALLY_OUTWARDED');

      // Now query summary
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{
              id: 'lot-case1',
              lot_id: 'LOT-C1',
              received_takas: 10,
              total_received_meters: '1000.000',
              outward_status: 'PARTIALLY_OUTWARDED',
            }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockResolvedValue([
                { id: 'tx-case1', outward_takas: 0, outward_meters: '500.000' },
              ]),
            }),
          }),
        });

      const summaryRes = await service.getOutwardTransactionsForLot('lot-case1');
      // Remaining takas remains completely unchanged at 10 rolls
      expect(summaryRes.summary.remaining_takas).toBe(10);
      expect(summaryRes.summary.outward_takas).toBe(0);
      // Remaining meters is 500.000
      expect(summaryRes.summary.remaining_meters).toBe('500.000');
      expect(summaryRes.summary.outward_meters).toBe('500.000');
      expect(summaryRes.summary.outward_status).toBe('PARTIALLY_OUTWARDED');
    });

    it('Case 2: Same lot -> enter remaining 500m, Takas blank -> remaining 10 takas / 0m and FULLY_OUTWARDED', async () => {
      // Prior outward state: 0 takas outwarded, 500m outwarded
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([{
                id: 'lot-case2',
                lot_id: 'LOT-C2',
                lot_number: 'LOT-C2',
                parent_lot_id: 'parent-1',
                received_takas: 10,
                total_received_meters: '1000.000',
                outward_status: 'PARTIALLY_OUTWARDED',
              }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{
              total_takas: 0,
              total_meters: '500.000',
            }]),
          }),
        });

      let insertedTxValues: any = null;
      mockDb.insert
        .mockReturnValueOnce({
          values: jest.fn().mockImplementation((val) => {
            insertedTxValues = val;
            return {
              returning: jest.fn().mockResolvedValue([{
                id: 'tx-case2',
                lot_id: 'lot-case2',
                outward_takas: 0,
                outward_meters: '500.000',
              }]),
            };
          }),
        })
        .mockReturnValueOnce({
          values: jest.fn().mockResolvedValue([{ id: 'movement-case2' }]),
        });

      let updatedSet: any = null;
      mockDb.update.mockReturnValue({
        set: jest.fn().mockImplementation((val) => {
          updatedSet = val;
          return {
            where: jest.fn().mockResolvedValue([{ id: 'lot-case2' }]),
          };
        }),
      });

      // Submit second 500m outward with takas blank/omitted
      const res = await service.importOutwardLots({
        rows: [{
          lot_number: 'LOT-C2',
          outward_meters: '500.000',
        }],
      }, 'user-1');

      expect(res.success).toBe(true);
      expect(insertedTxValues.outward_takas).toBe(0);
      expect(insertedTxValues.outward_meters).toBe('500.000');
      // Must transition to FULLY_OUTWARDED because all 1000m have been outwarded
      expect(updatedSet?.outward_status).toBe('FULLY_OUTWARDED');

      // Check summary
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{
              id: 'lot-case2',
              lot_id: 'LOT-C2',
              received_takas: 10,
              total_received_meters: '1000.000',
              outward_status: 'FULLY_OUTWARDED',
            }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockResolvedValue([
                { id: 'tx-1', outward_takas: 0, outward_meters: '500.000' },
                { id: 'tx-2', outward_takas: 0, outward_meters: '500.000' },
              ]),
            }),
          }),
        });

      const summaryRes = await service.getOutwardTransactionsForLot('lot-case2');
      expect(summaryRes.summary.remaining_takas).toBe(10);
      expect(summaryRes.summary.outward_takas).toBe(0);
      expect(summaryRes.summary.remaining_meters).toBe('0.000');
      expect(summaryRes.summary.outward_meters).toBe('1000.000');
      expect(summaryRes.summary.outward_status).toBe('FULLY_OUTWARDED');
    });

    it('Case 3: Explicit Takas still deducts correctly', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([{
                id: 'lot-case3',
                lot_id: 'LOT-C3',
                lot_number: 'LOT-C3',
                parent_lot_id: 'parent-1',
                received_takas: 10,
                total_received_meters: '1000.000',
              }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{
              total_takas: 0,
              total_meters: '0',
            }]),
          }),
        });

      let insertedTxValues: any = null;
      mockDb.insert
        .mockReturnValueOnce({
          values: jest.fn().mockImplementation((val) => {
            insertedTxValues = val;
            return {
              returning: jest.fn().mockResolvedValue([{
                id: 'tx-case3',
                lot_id: 'lot-case3',
                outward_takas: 4,
                outward_meters: '400.000',
              }]),
            };
          }),
        })
        .mockReturnValueOnce({
          values: jest.fn().mockResolvedValue([{ id: 'movement-case3' }]),
        });

      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ id: 'lot-case3' }]),
        }),
      });

      const res = await service.importOutwardLots({
        rows: [{
          lot_number: 'LOT-C3',
          outward_takas: 4,
          outward_meters: '400.000',
        }],
      }, 'user-1');

      expect(res.success).toBe(true);
      expect(insertedTxValues.outward_takas).toBe(4);
      expect(insertedTxValues.outward_meters).toBe('400.000');
    });

    it('Case 4: Excess meters rejected with UnprocessableEntityException', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([{
                id: 'lot-case4',
                lot_id: 'LOT-C4',
                lot_number: 'LOT-C4',
                parent_lot_id: 'parent-1',
                received_takas: 10,
                total_received_meters: '1000.000',
              }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{
              total_takas: 0,
              total_meters: '500.000', // 500m already outwarded -> remaining 500m
            }]),
          }),
        });

      // Attempt to outward 600m
      await expect(service.importOutwardLots({
        rows: [{
          lot_number: 'LOT-C4',
          outward_meters: '600.000',
        }],
      }, 'user-1')).rejects.toThrow(UnprocessableEntityException);
    });

    it('Case 5: Excess explicit takas accepted without error due to takas splitting', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([{
                id: 'lot-case5',
                lot_id: 'LOT-C5',
                lot_number: 'LOT-C5',
                parent_lot_id: 'parent-1',
                received_takas: 5,
                total_received_meters: '1000.000',
              }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{
              total_takas: 3, // 3 takas already outwarded -> 2 remain originally
              total_meters: '300.000',
            }]),
          }),
        });

      mockDb.insert
        .mockReturnValueOnce({
          values: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{
              id: 'tx-case5',
              lot_id: 'lot-case5',
              outward_takas: 4, // 4 > 2 remaining, accepted!
              outward_meters: '200.000',
            }]),
          }),
        })
        .mockReturnValueOnce({
          values: jest.fn().mockResolvedValue([{ id: 'mov-c5' }]),
        });

      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ id: 'lot-case5' }]),
        }),
      });

      const res = await service.importOutwardLots({
        rows: [{
          lot_number: 'LOT-C5',
          outward_takas: 4,
          outward_meters: '200.000',
        }],
      }, 'user-1');

      expect(res.success).toBe(true);
      expect(res.importedCount).toBe(1);
    });

    it('should correctly store independent meters: gMts -> outward_meters, fMts -> f_meters, sMts -> s_meters without derivation', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([{
                id: 'lot-indep',
                lot_id: 'LOT-INDEP',
                lot_number: 'LOT-INDEP',
                parent_lot_id: 'parent-1',
                received_takas: 10,
                total_received_meters: '1000.000',
              }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{
              total_takas: 0,
              total_meters: '0',
            }]),
          }),
        });

      let insertedValues: any = null;
      mockDb.insert
        .mockReturnValueOnce({
          values: jest.fn().mockImplementation((val) => {
            insertedValues = val;
            return {
              returning: jest.fn().mockResolvedValue([{
                id: 'tx-indep',
                ...val,
              }]),
            };
          }),
        })
        .mockReturnValueOnce({
          values: jest.fn().mockResolvedValue([{ id: 'mov-indep' }]),
        });

      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ id: 'lot-indep' }]),
        }),
      });

      // gMts = 500, fMts = 430, sMts = 20 (430 + 20 != 500, must NOT reject or recalculate!)
      const res = await service.importOutwardLots({
        rows: [{
          lot_number: 'LOT-INDEP',
          outward_meters: '500.000',
          f_meters: '430.000',
          s_meters: '20.000',
          bill_number: 'BILL-100',
          balance_meters: '300.000',
        }],
      }, 'user-1');

      expect(res.success).toBe(true);
      expect(insertedValues.outward_meters).toBe('500.000');
      expect(insertedValues.f_meters).toBe('430.000');
      expect(insertedValues.s_meters).toBe('20.000');
      expect(insertedValues.challan_number).toBe('BILL-100');
    });

    it('should set PARTIALLY_OUTWARDED when Bal gMts > 0', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([{
                id: 'lot-bal1',
                lot_id: 'LOT-BAL1',
                parent_lot_id: 'parent-1',
                received_takas: 10,
                total_received_meters: '1000.000',
              }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{ total_takas: 0, total_meters: '0' }]),
          }),
        });

      mockDb.insert
        .mockReturnValueOnce({
          values: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{ id: 'tx-bal1', outward_meters: '500.000' }]),
          }),
        })
        .mockReturnValueOnce({ values: jest.fn().mockResolvedValue([{ id: 'mov-1' }]) });

      let updatedStatus: string | null = null;
      mockDb.update.mockReturnValue({
        set: jest.fn().mockImplementation((val) => {
          updatedStatus = val.outward_status;
          return { where: jest.fn().mockResolvedValue([]) };
        }),
      });

      await service.importOutwardLots({
        rows: [{
          lot_number: 'LOT-BAL1',
          outward_meters: '500.000',
          balance_meters: '500.000', // Bal > 0
        }],
      }, 'user-1');

      expect(updatedStatus).toBe('PARTIALLY_OUTWARDED');
    });

    it('should set FULLY_OUTWARDED when Bal gMts == 0 or blank/null', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([{
                id: 'lot-bal2',
                lot_id: 'LOT-BAL2',
                parent_lot_id: 'parent-1',
                received_takas: 10,
                total_received_meters: '1000.000',
              }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{ total_takas: 0, total_meters: '0' }]),
          }),
        });

      mockDb.insert
        .mockReturnValueOnce({
          values: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{ id: 'tx-bal2', outward_meters: '500.000' }]),
          }),
        })
        .mockReturnValueOnce({ values: jest.fn().mockResolvedValue([{ id: 'mov-2' }]) });

      let updatedStatus: string | null = null;
      mockDb.update.mockReturnValue({
        set: jest.fn().mockImplementation((val) => {
          updatedStatus = val.outward_status;
          return { where: jest.fn().mockResolvedValue([]) };
        }),
      });

      await service.importOutwardLots({
        rows: [{
          lot_number: 'LOT-BAL2',
          outward_meters: '500.000',
          balance_meters: '0', // Bal == 0 -> FULLY_OUTWARDED
        }],
      }, 'user-1');

      expect(updatedStatus).toBe('FULLY_OUTWARDED');
    });

    it('should prefer the child lot whose own Lot No. matches over its siblings matched via the receipt header', async () => {
      // Receipt header carries lot_number "L-A", so the parent-receipt clause also matches sibling "L-B".
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([
                { id: 'child-a', lot_id: 'L-A', lot_number: 'L-A', parent_lot_id: 'rcpt-1', received_takas: 10, total_received_meters: '1000.000' },
                { id: 'child-b', lot_id: 'L-B', lot_number: 'L-B', parent_lot_id: 'rcpt-1', received_takas: 4, total_received_meters: '400.000' },
              ]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{ total_takas: 0, total_meters: '0' }]),
          }),
        });
      const txValues = jest.fn().mockReturnValue({
        returning: jest.fn().mockResolvedValue([{ id: 'tx-1', lot_id: 'child-a', outward_takas: 5, outward_meters: '495.000' }]),
      });
      mockDb.insert
        .mockReturnValueOnce({ values: txValues })
        .mockReturnValueOnce({ values: jest.fn().mockResolvedValue([{ id: 'movement-1' }]) });
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue([{ id: 'child-a' }]) }),
      });

      const res = await service.importOutwardLots({
        rows: [{ lot_number: 'L-A', outward_takas: 5, outward_meters: '495.000' }],
      }, 'user-1');

      expect(res.success).toBe(true);
      expect(txValues).toHaveBeenCalledWith(expect.objectContaining({ lot_id: 'child-a' }));
    });

    it('should throw UnprocessableEntityException when lot match is ambiguous', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            for: jest.fn().mockResolvedValue([
              { id: 'lot-1', lot_id: 'LOT-DUP', parent_lot_id: 'p-1' },
              { id: 'lot-2', lot_id: 'LOT-DUP', parent_lot_id: 'p-2' },
            ]),
          }),
        }),
      });

      await expect(service.importOutwardLots({
        rows: [{
          lot_number: 'LOT-DUP',
          party_name: 'Customer X',
          quality_name: 'Quality Y',
          outward_meters: '500.000',
        }],
      }, 'user-1')).rejects.toThrow(UnprocessableEntityException);
    });

    it('should strip leading DYED prefix for quality matching in importOutwardLots', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([
                { id: 'lot-dyed-1', lot_id: 'LOT-D1', parent_lot_id: 'p-1', quality_id: 'q-1', total_received_meters: '1000.000' },
              ]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{ total_takas: 0, total_meters: '0' }]),
          }),
        });

      let insertedQualityName: string | null = null;
      mockDb.insert
        .mockReturnValueOnce({
          values: jest.fn().mockImplementation((val) => {
            insertedQualityName = val.quality_name;
            return {
              returning: jest.fn().mockResolvedValue([{ id: 'tx-dyed', outward_meters: '500.000' }]),
            };
          }),
        })
        .mockReturnValueOnce({ values: jest.fn().mockResolvedValue([{ id: 'mov-dyed' }]) });

      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

      const res = await service.importOutwardLots({
        rows: [{
          lot_number: 'LOT-D1',
          party_name: 'Customer X',
          quality_name: 'DYED 60X60 CHIFFON',
          outward_meters: '500.000',
          balance_meters: '0',
        }],
      }, 'user-1');

      expect(res.importedCount).toBe(1);
      // Confirms raw quality name is preserved for audit trail
      expect(mockAuditService.logTx).toHaveBeenCalledWith(
        mockDb,
        expect.objectContaining({
          newData: expect.objectContaining({
            quality_name: 'DYED 60X60 CHIFFON',
          }),
        }),
      );
    });

    it('should skip lots that are already FULLY_OUTWARDED without throwing error', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([
                {
                  id: 'lot-full-1',
                  lot_id: 'LOT-FULL-1',
                  lot_number: '10030',
                  parent_lot_id: 'p-1',
                  outward_status: 'FULLY_OUTWARDED',
                  total_received_meters: '1535.000',
                },
              ]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{ total_takas: 10, total_meters: '1535.000' }]),
          }),
        });

      const res = await service.importOutwardLots({
        rows: [{
          lot_number: '10030',
          party_name: 'Customer A',
          outward_meters: '500.000',
        }],
      }, 'user-1');

      expect(res.importedCount).toBe(0);
      expect(res.skippedCount).toBe(1);
      expect(res.skippedLots).toEqual([
        { lot_number: '10030', reason: 'Already fully outwarded' },
      ]);
      expect(res.errorCount).toBe(0);
      // Ensure no transaction was inserted
      expect(mockDb.insert).not.toHaveBeenCalled();
    });

    it('should skip lots where remainingMeters <= 0.001 even if outward_status is not yet FULLY_OUTWARDED', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([
                {
                  id: 'lot-rem-0',
                  lot_id: 'LOT-REM-0',
                  lot_number: '10031',
                  parent_lot_id: 'p-1',
                  outward_status: 'PARTIALLY_OUTWARDED',
                  total_received_meters: '1000.000',
                },
              ]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{ total_takas: 5, total_meters: '1000.000' }]),
          }),
        });

      const res = await service.importOutwardLots({
        rows: [{
          lot_number: '10031',
          party_name: 'Customer B',
          outward_meters: '200.000',
        }],
      }, 'user-1');

      expect(res.importedCount).toBe(0);
      expect(res.skippedCount).toBe(1);
      expect(res.skippedLots[0]).toEqual({ lot_number: '10031', reason: 'Already fully outwarded' });
    });

    it('should match inward lot by Lot No + Customer when Quality differs', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([
                {
                  id: 'lot-diff-qual',
                  lot_id: '8991',
                  lot_number: '8991',
                  parent_lot_id: 'p-1',
                  quality_id: 'q-twill',
                  total_received_meters: '1000.000',
                },
              ]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{ total_takas: 0, total_meters: '0' }]),
          }),
        });

      mockDb.insert
        .mockReturnValueOnce({
          values: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{ id: 'tx-diff', outward_meters: '300.000' }]),
          }),
        })
        .mockReturnValueOnce({ values: jest.fn().mockResolvedValue([{ id: 'mov-diff' }]) });

      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

      const res = await service.importOutwardLots({
        rows: [{
          lot_number: '8991',
          party_name: 'A TEX',
          quality_name: 'DYED TWILL BLOOMING',
          outward_meters: '300.000',
          balance_meters: '700',
        }],
      }, 'user-1');

      expect(res.importedCount).toBe(1);
      expect(res.skippedCount).toBe(0);
    });

    it('should disambiguate multiple lots for same Lot+Customer using quality', async () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              for: jest.fn().mockResolvedValue([
                { id: 'child-1', lot_id: '9999', lot_number: '9999', quality_id: 'q-cotton', total_received_meters: '500.000' },
                { id: 'child-2', lot_id: '9999', lot_number: '9999', quality_id: 'q-silk', total_received_meters: '500.000' },
              ]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([
              { id: 'q-cotton', quality_name: 'COTTON VOIL', quality_code: 'CV' },
              { id: 'q-silk', quality_name: 'PURE SILK', quality_code: 'PS' },
            ]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{ total_takas: 0, total_meters: '0' }]),
          }),
        });

      mockDb.insert
        .mockReturnValueOnce({
          values: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{ id: 'tx-cotton', outward_meters: '200.000' }]),
          }),
        })
        .mockReturnValueOnce({ values: jest.fn().mockResolvedValue([{ id: 'mov-cotton' }]) });

      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

      const res = await service.importOutwardLots({
        rows: [{
          lot_number: '9999',
          party_name: 'Party XYZ',
          quality_name: 'DYED COTTON VOIL',
          outward_meters: '200.000',
        }],
      }, 'user-1');

      expect(res.importedCount).toBe(1);
    });
  });
});

