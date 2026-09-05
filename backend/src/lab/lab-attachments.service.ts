import {
  Injectable,
  Inject,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as labSchema from '../drizzle/schema/lab.schema';
import * as securitySchema from '../drizzle/schema/security.schema';
import { eq, and, asc } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';

export interface UploadedAttachmentFile {
  buffer: Buffer;
  mimetype: string;
  size: number;
  originalname: string;
}

const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
];

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

@Injectable()
export class LabAttachmentsService {
  constructor(
    @Inject(DRIZZLE)
    private db: PostgresJsDatabase<typeof labSchema & typeof securitySchema>,
    private auditService: AuditService,
  ) {}

  async findAttachments(trialId: string) {
    const [trial] = await this.db
      .select({ id: labSchema.lab_trials.id })
      .from(labSchema.lab_trials)
      .where(eq(labSchema.lab_trials.id, trialId));

    if (!trial) {
      throw new NotFoundException('Lab trial not found');
    }

    return this.db
      .select({
        id: labSchema.lab_trial_attachments.id,
        trial_id: labSchema.lab_trial_attachments.trial_id,
        file_name: labSchema.lab_trial_attachments.file_name,
        file_type: labSchema.lab_trial_attachments.file_type,
        file_size: labSchema.lab_trial_attachments.file_size,
        file_data: labSchema.lab_trial_attachments.file_data,
        uploaded_by: labSchema.lab_trial_attachments.uploaded_by,
        created_at: labSchema.lab_trial_attachments.created_at,
        uploader_name: securitySchema.users.username,
        uploader_username: securitySchema.users.username,
      })
      .from(labSchema.lab_trial_attachments)
      .leftJoin(
        securitySchema.users,
        eq(labSchema.lab_trial_attachments.uploaded_by, securitySchema.users.id),
      )
      .where(eq(labSchema.lab_trial_attachments.trial_id, trialId))
      .orderBy(asc(labSchema.lab_trial_attachments.created_at));
  }

  async createAttachment(
    trialId: string,
    file: UploadedAttachmentFile,
    userId: string,
    userRole: string,
  ) {
    if (!file || !file.buffer) {
      throw new BadRequestException('NO_FILE_PROVIDED');
    }

    if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      throw new BadRequestException(
        'Invalid file type. Allowed formats: JPG, PNG, WebP, PDF',
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      throw new BadRequestException('File exceeds the maximum limit of 10MB');
    }

    const [trial] = await this.db
      .select()
      .from(labSchema.lab_trials)
      .where(eq(labSchema.lab_trials.id, trialId));

    if (!trial) {
      throw new NotFoundException('Lab trial not found');
    }

    // Role-based lifecycle enforcement
    if (userRole === 'LAB_ASSISTANT') {
      if (trial.status === 'PENDING' || trial.status === 'APPROVED') {
        throw new BadRequestException(
          `Lab assistants cannot upload attachments while trial is in ${trial.status} status`,
        );
      }
    } else if (userRole !== 'MILL_MASTER') {
      throw new ForbiddenException(
        'You do not have permission to upload attachments for this trial',
      );
    }

    const fileData = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;

    const [newAttachment] = await this.db
      .insert(labSchema.lab_trial_attachments)
      .values({
        trial_id: trialId,
        file_name: file.originalname || 'attachment',
        file_type: file.mimetype,
        file_size: file.size,
        file_data: fileData,
        uploaded_by: userId,
      })
      .returning();

    await this.auditService.log({
      userId,
      action: 'LAB_TRIAL_ATTACHMENT_UPLOADED',
      entityType: 'lab_trial_attachments',
      entityId: newAttachment.id,
      newData: {
        trial_id: trialId,
        file_name: newAttachment.file_name,
        file_type: newAttachment.file_type,
        file_size: newAttachment.file_size,
      },
    });

    // Fetch with uploader name to return complete object
    const [createdWithUser] = await this.db
      .select({
        id: labSchema.lab_trial_attachments.id,
        trial_id: labSchema.lab_trial_attachments.trial_id,
        file_name: labSchema.lab_trial_attachments.file_name,
        file_type: labSchema.lab_trial_attachments.file_type,
        file_size: labSchema.lab_trial_attachments.file_size,
        file_data: labSchema.lab_trial_attachments.file_data,
        uploaded_by: labSchema.lab_trial_attachments.uploaded_by,
        created_at: labSchema.lab_trial_attachments.created_at,
        uploader_name: securitySchema.users.username,
        uploader_username: securitySchema.users.username,
      })
      .from(labSchema.lab_trial_attachments)
      .leftJoin(
        securitySchema.users,
        eq(labSchema.lab_trial_attachments.uploaded_by, securitySchema.users.id),
      )
      .where(eq(labSchema.lab_trial_attachments.id, newAttachment.id));

    return createdWithUser || newAttachment;
  }

  async deleteAttachment(
    trialId: string,
    attachmentId: string,
    userId: string,
    userRole: string,
  ) {
    const [trial] = await this.db
      .select()
      .from(labSchema.lab_trials)
      .where(eq(labSchema.lab_trials.id, trialId));

    if (!trial) {
      throw new NotFoundException('Lab trial not found');
    }

    const [attachment] = await this.db
      .select()
      .from(labSchema.lab_trial_attachments)
      .where(
        and(
          eq(labSchema.lab_trial_attachments.id, attachmentId),
          eq(labSchema.lab_trial_attachments.trial_id, trialId),
        ),
      );

    if (!attachment) {
      throw new NotFoundException('Attachment not found');
    }

    // Role-based delete authorization
    if (userRole === 'LAB_ASSISTANT') {
      if (trial.status === 'PENDING' || trial.status === 'APPROVED') {
        throw new BadRequestException(
          `Lab assistants cannot delete attachments while trial is in ${trial.status} status`,
        );
      }
      if (attachment.uploaded_by !== userId) {
        throw new ForbiddenException(
          'Lab assistants can only delete attachments they uploaded',
        );
      }
    } else if (userRole !== 'MILL_MASTER') {
      throw new ForbiddenException(
        'You do not have permission to delete attachments',
      );
    }

    await this.db
      .delete(labSchema.lab_trial_attachments)
      .where(eq(labSchema.lab_trial_attachments.id, attachmentId));

    await this.auditService.log({
      userId,
      action: 'LAB_TRIAL_ATTACHMENT_DELETED',
      entityType: 'lab_trial_attachments',
      entityId: attachmentId,
      oldData: {
        trial_id: trialId,
        file_name: attachment.file_name,
      },
    });

    return { success: true };
  }
}
