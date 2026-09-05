import { Test, TestingModule } from '@nestjs/testing';
import { LabAttachmentsService, UploadedAttachmentFile } from './lab-attachments.service';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { AuditService } from '../audit/audit.service';
import { BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';

describe('LabAttachmentsService', () => {
  let service: LabAttachmentsService;
  let mockDb: any;
  let mockAuditService: any;

  const validFile: UploadedAttachmentFile = {
    buffer: Buffer.from('test-image-content'),
    mimetype: 'image/png',
    size: 1024,
    originalname: 'recipe_sheet.png',
  };

  const validPdfFile: UploadedAttachmentFile = {
    buffer: Buffer.from('test-pdf-content'),
    mimetype: 'application/pdf',
    size: 2048,
    originalname: 'recipe_doc.pdf',
  };

  beforeEach(async () => {
    mockDb = {
      select: jest.fn(),
      insert: jest.fn(),
      delete: jest.fn(),
    };

    mockAuditService = {
      log: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LabAttachmentsService,
        {
          provide: DRIZZLE,
          useValue: mockDb,
        },
        {
          provide: AuditService,
          useValue: mockAuditService,
        },
      ],
    }).compile();

    service = module.get<LabAttachmentsService>(LabAttachmentsService);
  });

  describe('findAttachments', () => {
    it('should throw NotFoundException if trial does not exist', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([]),
        }),
      });

      await expect(service.findAttachments('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should return attachments for trial ordered by created_at', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'trial-1' }]),
        }),
      });

      const mockAttachments = [
        {
          id: 'att-1',
          trial_id: 'trial-1',
          file_name: 'scan.jpg',
          file_type: 'image/jpeg',
          file_size: 1024,
          file_data: 'data:image/jpeg;base64,...',
          uploaded_by: 'user-1',
          uploader_name: 'Alice',
          created_at: new Date(),
        },
      ];

      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          leftJoin: jest.fn().mockReturnValueOnce({
            where: jest.fn().mockReturnValueOnce({
              orderBy: jest.fn().mockResolvedValueOnce(mockAttachments),
            }),
          }),
        }),
      });

      const result = await service.findAttachments('trial-1');
      expect(result).toEqual(mockAttachments);
    });
  });

  describe('createAttachment', () => {
    it('should throw BadRequestException if no file is provided', async () => {
      await expect(
        service.createAttachment('trial-1', null as any, 'user-1', 'LAB_ASSISTANT'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if file type is not allowed', async () => {
      const invalidFile: UploadedAttachmentFile = {
        buffer: Buffer.from('data'),
        mimetype: 'application/x-executable',
        size: 100,
        originalname: 'malicious.exe',
      };

      await expect(
        service.createAttachment('trial-1', invalidFile, 'user-1', 'LAB_ASSISTANT'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if file size exceeds 10MB', async () => {
      const oversizedFile: UploadedAttachmentFile = {
        buffer: Buffer.from('large'),
        mimetype: 'image/jpeg',
        size: 11 * 1024 * 1024,
        originalname: 'huge.jpg',
      };

      await expect(
        service.createAttachment('trial-1', oversizedFile, 'user-1', 'LAB_ASSISTANT'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException if trial does not exist', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([]),
        }),
      });

      await expect(
        service.createAttachment('trial-1', validFile, 'user-1', 'LAB_ASSISTANT'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException if Lab Assistant tries to upload to PENDING trial', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'trial-1', status: 'PENDING' }]),
        }),
      });

      await expect(
        service.createAttachment('trial-1', validFile, 'user-assistant', 'LAB_ASSISTANT'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if Lab Assistant tries to upload to APPROVED trial', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'trial-1', status: 'APPROVED' }]),
        }),
      });

      await expect(
        service.createAttachment('trial-1', validFile, 'user-assistant', 'LAB_ASSISTANT'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should allow Lab Assistant to upload to DRAFT trial', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'trial-1', status: 'DRAFT' }]),
        }),
      });

      const insertedRow = {
        id: 'att-new',
        trial_id: 'trial-1',
        file_name: validFile.originalname,
        file_type: validFile.mimetype,
        file_size: validFile.size,
        file_data: `data:${validFile.mimetype};base64,${validFile.buffer.toString('base64')}`,
        uploaded_by: 'user-assistant',
      };

      mockDb.insert.mockReturnValueOnce({
        values: jest.fn().mockReturnValueOnce({
          returning: jest.fn().mockResolvedValueOnce([insertedRow]),
        }),
      });

      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          leftJoin: jest.fn().mockReturnValueOnce({
            where: jest.fn().mockResolvedValueOnce([
              { ...insertedRow, uploader_name: 'Assistant User' },
            ]),
          }),
        }),
      });

      const result = await service.createAttachment(
        'trial-1',
        validFile,
        'user-assistant',
        'LAB_ASSISTANT',
      );

      expect(result.id).toBe('att-new');
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'LAB_TRIAL_ATTACHMENT_UPLOADED',
        }),
      );
    });

    it('should allow Mill Master to upload during PENDING status', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'trial-1', status: 'PENDING' }]),
        }),
      });

      const insertedRow = {
        id: 'att-mm',
        trial_id: 'trial-1',
        file_name: validPdfFile.originalname,
        file_type: validPdfFile.mimetype,
        file_size: validPdfFile.size,
        file_data: `data:${validPdfFile.mimetype};base64,${validPdfFile.buffer.toString('base64')}`,
        uploaded_by: 'user-master',
      };

      mockDb.insert.mockReturnValueOnce({
        values: jest.fn().mockReturnValueOnce({
          returning: jest.fn().mockResolvedValueOnce([insertedRow]),
        }),
      });

      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          leftJoin: jest.fn().mockReturnValueOnce({
            where: jest.fn().mockResolvedValueOnce([
              { ...insertedRow, uploader_name: 'Mill Master' },
            ]),
          }),
        }),
      });

      const result = await service.createAttachment(
        'trial-1',
        validPdfFile,
        'user-master',
        'MILL_MASTER',
      );

      expect(result.id).toBe('att-mm');
      expect(result.file_type).toBe('application/pdf');
    });
  });

  describe('deleteAttachment', () => {
    it('should throw NotFoundException if trial does not exist', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([]),
        }),
      });

      await expect(
        service.deleteAttachment('trial-1', 'att-1', 'user-1', 'MILL_MASTER'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFoundException if attachment does not exist on trial', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'trial-1', status: 'DRAFT' }]),
        }),
      });

      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([]),
        }),
      });

      await expect(
        service.deleteAttachment('trial-1', 'att-1', 'user-1', 'MILL_MASTER'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if Lab Assistant attempts to delete someone elses attachment', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'trial-1', status: 'DRAFT' }]),
        }),
      });

      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([
            { id: 'att-1', trial_id: 'trial-1', uploaded_by: 'user-other' },
          ]),
        }),
      });

      await expect(
        service.deleteAttachment('trial-1', 'att-1', 'user-assistant', 'LAB_ASSISTANT'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw BadRequestException if Lab Assistant attempts to delete during PENDING status', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'trial-1', status: 'PENDING' }]),
        }),
      });

      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([
            { id: 'att-1', trial_id: 'trial-1', uploaded_by: 'user-assistant' },
          ]),
        }),
      });

      await expect(
        service.deleteAttachment('trial-1', 'att-1', 'user-assistant', 'LAB_ASSISTANT'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should allow Lab Assistant to delete own attachment on DRAFT trial', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'trial-1', status: 'DRAFT' }]),
        }),
      });

      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([
            { id: 'att-1', trial_id: 'trial-1', uploaded_by: 'user-assistant', file_name: 'test.jpg' },
          ]),
        }),
      });

      mockDb.delete.mockReturnValueOnce({
        where: jest.fn().mockResolvedValueOnce(undefined),
      });

      const result = await service.deleteAttachment(
        'trial-1',
        'att-1',
        'user-assistant',
        'LAB_ASSISTANT',
      );

      expect(result).toEqual({ success: true });
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'LAB_TRIAL_ATTACHMENT_DELETED',
        }),
      );
    });

    it('should allow Mill Master to delete any attachment even in PENDING trial', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([{ id: 'trial-1', status: 'PENDING' }]),
        }),
      });

      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValueOnce({
          where: jest.fn().mockResolvedValueOnce([
            { id: 'att-1', trial_id: 'trial-1', uploaded_by: 'user-assistant', file_name: 'test.jpg' },
          ]),
        }),
      });

      mockDb.delete.mockReturnValueOnce({
        where: jest.fn().mockResolvedValueOnce(undefined),
      });

      const result = await service.deleteAttachment(
        'trial-1',
        'att-1',
        'user-master',
        'MILL_MASTER',
      );

      expect(result).toEqual({ success: true });
    });
  });
});
