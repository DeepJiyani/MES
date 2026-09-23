import 'reflect-metadata';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateInwardLotDto } from './dto/create-inward-lot.dto';
import { InwardLotItemDto, CreateMultipleInwardLotsDto } from './dto/create-multiple-inward-lots.dto';
import { ImportedLotRowDto } from './dto/import-excel-lots.dto';
import { InwardService } from './inward.service';
import { BadRequestException } from '@nestjs/common';

describe('Inward Received Takas Validation — Focused Test Matrix', () => {
  describe('CreateInwardLotDto Validation', () => {
    const baseValid = {
      inward_type: 'MATERIAL_TRANSFER',
      customer_id: '123e4567-e89b-12d3-a456-426614174000',
      quality_id: '123e4567-e89b-12d3-a456-426614174001',
      total_received_meters: '100.000',
    };

    it('10 -> PASS', async () => {
      const dto = plainToInstance(CreateInwardLotDto, { ...baseValid, received_takas: 10 });
      const errors = await validate(dto);
      expect(errors.filter((e) => e.property === 'received_takas')).toHaveLength(0);
      expect(dto.received_takas).toBe(10);
    });

    it('0 -> PASS', async () => {
      const dto = plainToInstance(CreateInwardLotDto, { ...baseValid, received_takas: 0 });
      const errors = await validate(dto);
      expect(errors.filter((e) => e.property === 'received_takas')).toHaveLength(0);
      expect(dto.received_takas).toBe(0);
    });

    it('-10 -> PASS', async () => {
      const dto = plainToInstance(CreateInwardLotDto, { ...baseValid, received_takas: -10 });
      const errors = await validate(dto);
      expect(errors.filter((e) => e.property === 'received_takas')).toHaveLength(0);
      expect(dto.received_takas).toBe(-10);
    });

    it('blank ("") -> PASS', async () => {
      const dto = plainToInstance(CreateInwardLotDto, { ...baseValid, received_takas: '' });
      const errors = await validate(dto);
      expect(errors.filter((e) => e.property === 'received_takas')).toHaveLength(0);
      expect(dto.received_takas).toBeNull();
    });

    it('null -> PASS', async () => {
      const dto = plainToInstance(CreateInwardLotDto, { ...baseValid, received_takas: null });
      const errors = await validate(dto);
      expect(errors.filter((e) => e.property === 'received_takas')).toHaveLength(0);
      expect(dto.received_takas).toBeNull();
    });

    it('undefined (omitted) -> PASS', async () => {
      const dto = plainToInstance(CreateInwardLotDto, { ...baseValid });
      const errors = await validate(dto);
      expect(errors.filter((e) => e.property === 'received_takas')).toHaveLength(0);
    });

    it('10.5 -> FAIL', async () => {
      const dto = plainToInstance(CreateInwardLotDto, { ...baseValid, received_takas: 10.5 });
      const errors = await validate(dto);
      const takasErrors = errors.filter((e) => e.property === 'received_takas');
      expect(takasErrors.length).toBeGreaterThan(0);
    });

    it('abc -> FAIL', async () => {
      const dto = plainToInstance(CreateInwardLotDto, { ...baseValid, received_takas: 'abc' });
      const errors = await validate(dto);
      const takasErrors = errors.filter((e) => e.property === 'received_takas');
      expect(takasErrors.length).toBeGreaterThan(0);
    });
  });

  describe('InwardLotItemDto Validation (Bulk/Child Lots)', () => {
    const baseValid = {
      quality_id: '123e4567-e89b-12d3-a456-426614174001',
      total_received_meters: '100.000',
    };

    it('10 -> PASS', async () => {
      const dto = plainToInstance(InwardLotItemDto, { ...baseValid, received_takas: 10 });
      const errors = await validate(dto);
      expect(errors.filter((e) => e.property === 'received_takas')).toHaveLength(0);
    });

    it('0 -> PASS', async () => {
      const dto = plainToInstance(InwardLotItemDto, { ...baseValid, received_takas: 0 });
      const errors = await validate(dto);
      expect(errors.filter((e) => e.property === 'received_takas')).toHaveLength(0);
    });

    it('-10 -> PASS', async () => {
      const dto = plainToInstance(InwardLotItemDto, { ...baseValid, received_takas: -10 });
      const errors = await validate(dto);
      expect(errors.filter((e) => e.property === 'received_takas')).toHaveLength(0);
    });

    it('blank ("") -> PASS', async () => {
      const dto = plainToInstance(InwardLotItemDto, { ...baseValid, received_takas: '' });
      const errors = await validate(dto);
      expect(errors.filter((e) => e.property === 'received_takas')).toHaveLength(0);
    });

    it('null -> PASS', async () => {
      const dto = plainToInstance(InwardLotItemDto, { ...baseValid, received_takas: null });
      const errors = await validate(dto);
      expect(errors.filter((e) => e.property === 'received_takas')).toHaveLength(0);
    });

    it('10.5 -> FAIL', async () => {
      const dto = plainToInstance(InwardLotItemDto, { ...baseValid, received_takas: 10.5 });
      const errors = await validate(dto);
      expect(errors.filter((e) => e.property === 'received_takas').length).toBeGreaterThan(0);
    });

    it('abc -> FAIL', async () => {
      const dto = plainToInstance(InwardLotItemDto, { ...baseValid, received_takas: 'abc' });
      const errors = await validate(dto);
      expect(errors.filter((e) => e.property === 'received_takas').length).toBeGreaterThan(0);
    });
  });

  describe('ImportedLotRowDto Validation (Excel Import)', () => {
    const baseValid = {
      customer_id: '123e4567-e89b-12d3-a456-426614174000',
      quality_id: '123e4567-e89b-12d3-a456-426614174001',
      total_received_meters: '100.000',
    };

    it('10 -> PASS', async () => {
      const dto = plainToInstance(ImportedLotRowDto, { ...baseValid, received_takas: 10 });
      const errors = await validate(dto);
      expect(errors.filter((e) => e.property === 'received_takas')).toHaveLength(0);
    });

    it('0 -> PASS', async () => {
      const dto = plainToInstance(ImportedLotRowDto, { ...baseValid, received_takas: 0 });
      const errors = await validate(dto);
      expect(errors.filter((e) => e.property === 'received_takas')).toHaveLength(0);
    });

    it('-10 -> PASS', async () => {
      const dto = plainToInstance(ImportedLotRowDto, { ...baseValid, received_takas: -10 });
      const errors = await validate(dto);
      expect(errors.filter((e) => e.property === 'received_takas')).toHaveLength(0);
    });

    it('blank ("") -> PASS', async () => {
      const dto = plainToInstance(ImportedLotRowDto, { ...baseValid, received_takas: '' });
      const errors = await validate(dto);
      expect(errors.filter((e) => e.property === 'received_takas')).toHaveLength(0);
    });

    it('null -> PASS', async () => {
      const dto = plainToInstance(ImportedLotRowDto, { ...baseValid, received_takas: null });
      const errors = await validate(dto);
      expect(errors.filter((e) => e.property === 'received_takas')).toHaveLength(0);
    });

    it('10.5 -> FAIL', async () => {
      const dto = plainToInstance(ImportedLotRowDto, { ...baseValid, received_takas: 10.5 });
      const errors = await validate(dto);
      expect(errors.filter((e) => e.property === 'received_takas').length).toBeGreaterThan(0);
    });

    it('abc -> FAIL', async () => {
      const dto = plainToInstance(ImportedLotRowDto, { ...baseValid, received_takas: 'abc' });
      const errors = await validate(dto);
      expect(errors.filter((e) => e.property === 'received_takas').length).toBeGreaterThan(0);
    });
  });

  describe('Service Level Validation (createMultipleLots & importExcelLots)', () => {
    let service: InwardService;
    let mockDb: any;
    let insertedRows: any[];

    beforeEach(() => {
      insertedRows = [];
      mockDb = {
        execute: jest.fn().mockResolvedValue([]),
        transaction: jest.fn(async (cb) => {
          const mockTx = {
            execute: jest.fn().mockImplementation((query) => {
              const str = query.queryChunks ? query.queryChunks.join('') : String(query);
              if (str.includes('inward_receipt_seq')) return [{ code: 'INW-20260922-0001' }];
              if (str.includes('lot_id_seq')) return [{ code: 'LOT-20260922-0001' }];
              if (str.includes('sample_id_seq')) return [{ code: 'SMP-20260922-0001' }];
              return [];
            }),
            select: jest.fn().mockReturnValue({
              from: jest.fn().mockReturnValue({
                where: jest.fn().mockReturnValue({
                  limit: jest.fn().mockResolvedValue([]),
                }),
              }),
            }),
            insert: jest.fn().mockImplementation(() => ({
              values: jest.fn().mockImplementation((val) => {
                insertedRows.push(val);
                return {
                  returning: jest.fn().mockReturnValue([{ id: 'mock-id', ...val }]),
                };
              }),
            })),
          };
          return cb(mockTx);
        }),
        select: jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{ id: 'cust-1' }, { id: 'qual-1' }]),
          }),
        }),
      };

      service = new InwardService(mockDb, { logTx: jest.fn().mockResolvedValue(undefined) } as any, {} as any);
    });

    describe('createMultipleLots', () => {
      const testCases = [
        { label: '10', value: 10, shouldPass: true, expectedTakas: 10, expectedPieces: 10 },
        { label: '0', value: 0, shouldPass: true, expectedTakas: 0, expectedPieces: 0 },
        { label: '-10', value: -10, shouldPass: true, expectedTakas: -10, expectedPieces: 0 },
        { label: 'blank', value: '', shouldPass: true, expectedTakas: null, expectedPieces: 0 },
        { label: 'null', value: null, shouldPass: true, expectedTakas: null, expectedPieces: 0 },
        { label: '10.5', value: 10.5, shouldPass: false },
        { label: 'abc', value: 'abc', shouldPass: false },
      ];

      for (const tc of testCases) {
        it(`${tc.label} -> ${tc.shouldPass ? 'PASS' : 'FAIL'}`, async () => {
          const payload = {
            inward_type: 'MATERIAL_TRANSFER',
            customer_id: 'cust-1',
            lots: [
              {
                quality_id: 'qual-1',
                total_received_meters: '100.000',
                received_takas: tc.value as any,
              },
            ],
          };

          if (tc.shouldPass) {
            insertedRows = [];
            const result = await service.createMultipleLots(payload as any, 'user-uuid');
            expect(result).toBeDefined();
            const childLotInsert = insertedRows.find((r) => r.parent_lot_id && r.lot_id?.startsWith('LOT-'));
            expect(childLotInsert).toBeDefined();
            expect(childLotInsert.received_takas).toBe(tc.expectedTakas);
            const pieces = insertedRows.filter((r) => r.barcode);
            expect(pieces).toHaveLength(tc.expectedPieces!);
          } else {
            await expect(service.createMultipleLots(payload as any, 'user-uuid')).rejects.toThrow(BadRequestException);
          }
        });
      }
    });

    describe('importExcelLots', () => {
      const testCases = [
        { label: '10', value: 10, shouldPass: true, expectedTakas: 10, expectedPieces: 10 },
        { label: '0', value: 0, shouldPass: true, expectedTakas: 0, expectedPieces: 0 },
        { label: '-10', value: -10, shouldPass: true, expectedTakas: -10, expectedPieces: 0 },
        { label: 'blank', value: '', shouldPass: true, expectedTakas: null, expectedPieces: 0 },
        { label: 'null', value: null, shouldPass: true, expectedTakas: null, expectedPieces: 0 },
        { label: '10.5', value: 10.5, shouldPass: false },
        { label: 'abc', value: 'abc', shouldPass: false },
      ];

      for (const tc of testCases) {
        it(`${tc.label} -> ${tc.shouldPass ? 'PASS' : 'FAIL'}`, async () => {
          const payload = {
            lots: [
              {
                customer_id: 'cust-1',
                quality_id: 'qual-1',
                total_received_meters: '100.000',
                received_takas: tc.value as any,
              },
            ],
          };

          if (tc.shouldPass) {
            insertedRows = [];
            const result = await service.importExcelLots(payload as any, 'user-uuid');
            expect(result).toBeDefined();
            const childLotInsert = insertedRows.find((r) => r.parent_lot_id && r.lot_id?.startsWith('LOT-'));
            expect(childLotInsert).toBeDefined();
            expect(childLotInsert.received_takas).toBe(tc.expectedTakas);
            const pieces = insertedRows.filter((r) => r.barcode);
            expect(pieces).toHaveLength(tc.expectedPieces!);
          } else {
            await expect(service.importExcelLots(payload as any, 'user-uuid')).rejects.toThrow(BadRequestException);
          }
        });
      }
    });
  });
});
