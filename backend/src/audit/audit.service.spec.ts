import { Test, TestingModule } from '@nestjs/testing';
import { AuditService } from './audit.service';
import { DRIZZLE } from '../drizzle/drizzle.module';

describe('AuditService', () => {
  let service: AuditService;
  let mockDb: any;

  beforeEach(async () => {
    mockDb = {
      insert: jest.fn().mockReturnValue({
        values: jest.fn().mockResolvedValue([{ id: 'audit-1' }]),
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuditService,
        {
          provide: DRIZZLE,
          useValue: mockDb,
        },
      ],
    }).compile();

    service = module.get<AuditService>(AuditService);
  });

  it('should sanitize passwords and tokens in old_data and new_data', async () => {
    const mockTx = {
      insert: jest.fn().mockReturnValue({
        values: jest.fn().mockResolvedValue([{ id: 'audit-1' }]),
      }),
    };

    await service.logTx(mockTx as any, {
      userId: 'user-123',
      action: 'UPDATE_USER',
      entityType: 'users',
      entityId: 'user-123',
      oldData: { password: 'secret1', email: 'test@example.com', access_token: 'jwt-old' },
      newData: { password: 'secret2', email: 'test2@example.com', refresh_token: 'jwt-new' },
    });

    expect(mockTx.insert).toHaveBeenCalled();
    const valuesCall = mockTx.insert().values.mock.calls[0][0];
    expect(valuesCall.old_data).toEqual({ email: 'test@example.com' });
    expect(valuesCall.new_data).toEqual({ email: 'test2@example.com' });
    expect(valuesCall.old_data.password).toBeUndefined();
    expect(valuesCall.new_data.password).toBeUndefined();
    expect(valuesCall.old_data.access_token).toBeUndefined();
    expect(valuesCall.new_data.refresh_token).toBeUndefined();
  });

  it('should propagate errors from tx.insert to cause transaction rollback', async () => {
    const mockFailingTx = {
      insert: jest.fn().mockReturnValue({
        values: jest.fn().mockRejectedValue(new Error('DB Audit Insert Failed')),
      }),
    };

    await expect(
      service.logTx(mockFailingTx as any, {
        userId: 'user-123',
        action: 'CREATE_CUSTOMER',
        entityType: 'customers',
        entityId: 'cust-1',
      })
    ).rejects.toThrow('DB Audit Insert Failed');
  });
});
