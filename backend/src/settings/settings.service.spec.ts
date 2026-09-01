import { Test, TestingModule } from '@nestjs/testing';
import { SettingsService } from './settings.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { BadRequestException } from '@nestjs/common';

describe('SettingsService', () => {
  let service: SettingsService;
  let mockDb: any;

  beforeEach(async () => {
    mockDb = {
      execute: jest.fn().mockResolvedValue([]),
      select: jest.fn(),
      insert: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SettingsService,
        { provide: DRIZZLE, useValue: mockDb },
      ],
    }).compile();

    service = module.get<SettingsService>(SettingsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getAllSettings and getSetting', () => {
    it('should return all settings as a key-value object', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockResolvedValue([
          { key: 'company_name', value: 'ABC Textile Mills' },
          { key: 'company_logo', value: 'data:image/png;base64,xxx' },
        ]),
      });

      const res = await service.getAllSettings();
      expect(res).toEqual({
        company_name: 'ABC Textile Mills',
        company_logo: 'data:image/png;base64,xxx',
      });
    });

    it('should return a specific setting by key', async () => {
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ key: 'company_name', value: 'ABC Textile Mills' }]),
        }),
      });

      const res = await service.getSetting('company_name');
      expect(res).toBe('ABC Textile Mills');
    });
  });

  describe('updateSettings', () => {
    it('should upsert settings and return all settings', async () => {
      const mockInsertChain = {
        values: jest.fn().mockReturnValue({
          onConflictDoUpdate: jest.fn().mockResolvedValue([]),
        }),
      };
      mockDb.insert.mockReturnValue(mockInsertChain);

      mockDb.select.mockReturnValue({
        from: jest.fn().mockResolvedValue([
          { key: 'company_name', value: 'New Textile Mills' },
        ]),
      });

      const res = await service.updateSettings({ company_name: 'New Textile Mills' });
      expect(res.company_name).toBe('New Textile Mills');
      expect(mockDb.insert).toHaveBeenCalled();
    });
  });

  describe('saveLogo', () => {
    it('should reject invalid file types', async () => {
      const invalidFile = {
        buffer: Buffer.from('test'),
        mimetype: 'application/pdf',
      };

      await expect(service.saveLogo(invalidFile as any)).rejects.toThrow(BadRequestException);
    });

    it('should accept valid image types and return base64 data url', async () => {
      const validFile = {
        buffer: Buffer.from('fake-image-bytes'),
        mimetype: 'image/png',
      };

      const mockInsertChain = {
        values: jest.fn().mockReturnValue({
          onConflictDoUpdate: jest.fn().mockResolvedValue([]),
        }),
      };
      mockDb.insert.mockReturnValue(mockInsertChain);

      mockDb.select.mockReturnValue({
        from: jest.fn().mockResolvedValue([
          { key: 'company_logo', value: 'data:image/png;base64,' + Buffer.from('fake-image-bytes').toString('base64') },
        ]),
      });

      const res = await service.saveLogo(validFile as any);
      expect(res).toContain('data:image/png;base64,');
    });
  });
});
