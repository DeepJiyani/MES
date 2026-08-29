import { Test, TestingModule } from '@nestjs/testing';
import { MachinesService } from './machines.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { ConflictException, NotFoundException } from '@nestjs/common';

describe('MachinesService Optimistic Locking & CRUD', () => {
  let service: MachinesService;
  let mockDb: any;
  let mockAuditService: any;

  beforeEach(async () => {
    mockAuditService = {
      logTx: jest.fn().mockResolvedValue(undefined),
    };

    mockDb = {
      transaction: jest.fn(async (cb) => {
        const fakeTx = {
          select: jest.fn().mockReturnValue({
            from: jest.fn().mockReturnValue({
              where: jest.fn().mockResolvedValue([
                {
                  id: 'mac-1',
                  workstation_id: 'WS-01',
                  machine_name: 'Stenter 1',
                  version: 5,
                  is_operational: true,
                  status: 'IDLE',
                },
              ]),
            }),
          }),
          update: jest.fn().mockReturnValue({
            set: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                returning: jest.fn().mockResolvedValue([
                  {
                    id: 'mac-1',
                    workstation_id: 'WS-01',
                    machine_name: 'Stenter 1 Updated',
                    version: 6,
                    is_operational: true,
                    status: 'RUNNING',
                  },
                ]),
              }),
            }),
          }),
          insert: jest.fn().mockReturnValue({
            values: jest.fn().mockReturnValue({
              returning: jest.fn().mockResolvedValue([
                { id: 'mac-1', workstation_id: 'WS-01', version: 1 },
              ]),
            }),
          }),
        };
        return await cb(fakeTx);
      }),
      select: jest.fn().mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([
            { id: 'mac-1', workstation_id: 'WS-01', version: 5 },
          ]),
        }),
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MachinesService,
        { provide: DRIZZLE, useValue: mockDb },
        { provide: AuditService, useValue: mockAuditService },
      ],
    }).compile();

    service = module.get<MachinesService>(MachinesService);
  });

  it('should successfully update machine and increment version when version matches', async () => {
    const result = await service.update(
      'mac-1',
      { machine_name: 'Stenter 1 Updated', status: 'RUNNING', version: 5 },
      'user-1'
    );

    expect(result.version).toBe(6);
    expect(mockAuditService.logTx).toHaveBeenCalled();
  });

  it('should throw ConflictException (HTTP 409) if version does not match (stale update)', async () => {
    mockDb.transaction = jest.fn(async (cb) => {
      const fakeTx = {
        select: jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([
              { id: 'mac-1', workstation_id: 'WS-01', version: 6 }, // DB version is now 6
            ]),
          }),
        }),
        update: jest.fn().mockReturnValue({
          set: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              returning: jest.fn().mockResolvedValue([]), // 0 rows updated because version predicate failed
            }),
          }),
        }),
      };
      return await cb(fakeTx);
    });

    await expect(
      service.update('mac-1', { machine_name: 'Overwrite Attempt', version: 5 }, 'user-1')
    ).rejects.toThrow(ConflictException);
  });

  it('should deactivate machine and record DEACTIVATE_MACHINE audit log', async () => {
    const result = await service.deactivate('mac-1', 'user-1');
    expect(mockAuditService.logTx).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'DEACTIVATE_MACHINE', entityId: 'mac-1' })
    );
  });

  describe('Machine Classes', () => {
    it('should return all machine classes from DB or fallback', async () => {
      mockDb.select = jest.fn().mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            orderBy: jest.fn().mockResolvedValue([
              { id: 'mc-1', class_name: 'JET_DYEING' },
              { id: 'mc-2', class_name: 'STENTER' },
            ]),
          }),
        }),
      });

      const classes = await service.findAllClasses();
      expect(classes.length).toBe(2);
      expect(classes[0].class_name).toBe('JET_DYEING');
    });

    it('should create a new machine class with normalized uppercase name', async () => {
      mockDb.select = jest.fn().mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]), // not existing
        }),
      });
      mockDb.insert = jest.fn().mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([
            { id: 'mc-new', class_name: 'FINISHING_SPECIAL' },
          ]),
        }),
      });

      const result = await service.createClass('finishing special', 'user-1');
      expect(result.class_name).toBe('FINISHING_SPECIAL');
      expect(mockDb.insert).toHaveBeenCalled();
    });

    it('should throw BadRequestException if class name is empty', async () => {
      await expect(service.createClass('   ', 'user-1')).rejects.toThrow();
    });

    it('should throw ConflictException if class already exists', async () => {
      mockDb.select = jest.fn().mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ id: 'mc-1', class_name: 'FINISHING_SPECIAL' }]),
        }),
      });

      await expect(service.createClass('FINISHING_SPECIAL', 'user-1')).rejects.toThrow(ConflictException);
    });
  });
});
