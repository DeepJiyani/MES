import { pgTable, uuid, varchar, numeric, timestamp, integer, text, jsonb, unique } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { customers, weavers, qualities, colors, processes, sub_processes } from './masters.schema';
import { users } from './security.schema';
import { chemicals } from './chemicals.schema';

export const lab_trials = pgTable('lab_trials', {
  id: uuid('id').primaryKey().defaultRandom(),
  lab_process_id: varchar('lab_process_id', { length: 32 }).notNull().unique(),
  customer_id: uuid('customer_id').references(() => customers.id),
  weaver_id: uuid('weaver_id').references(() => weavers.id),
  quality_id: uuid('quality_id').references(() => qualities.id),
  color_id: uuid('color_id').references(() => colors.id),
  target_color: varchar('target_color', { length: 64 }),
  color_density_percent: numeric('color_density_percent', { precision: 5, scale: 2 }).notNull(),
  lab_assistant_id: uuid('lab_assistant_id').references(() => users.id),
  status: varchar('status', { length: 32 }).notNull(),
  approved_by: uuid('approved_by').references(() => users.id),
  approved_at: timestamp('approved_at', { withTimezone: true }),
  gsm: numeric('gsm', { precision: 10, scale: 2 }),
  glm: numeric('glm', { precision: 10, scale: 2 }),
  structure_version: varchar('structure_version', { length: 8 }).notNull().default('v1'),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const lab_trial_processes = pgTable('lab_trial_processes', {
  id: uuid('id').primaryKey().defaultRandom(),
  trial_id: uuid('trial_id').references(() => lab_trials.id, { onDelete: 'cascade' }).notNull(),
  process_id: uuid('process_id').references(() => processes.id).notNull(),
  sequence_no: integer('sequence_no').notNull(),
  notes: text('notes'),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  unqSeq: unique('uq_lab_trial_processes_seq').on(t.trial_id, t.sequence_no),
}));

export const lab_trial_operations = pgTable('lab_trial_operations', {
  id: uuid('id').primaryKey().defaultRandom(),
  trial_process_id: uuid('trial_process_id').references(() => lab_trial_processes.id, { onDelete: 'cascade' }).notNull(),
  operation_name: varchar('operation_name', { length: 128 }).notNull(),
  operation_type_id: uuid('operation_type_id').references(() => sub_processes.id),
  sequence_no: integer('sequence_no').notNull(),
  notes: text('notes'),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  unqSeq: unique('uq_lab_trial_operations_seq').on(t.trial_process_id, t.sequence_no),
}));

export const lab_trial_instructions = pgTable('lab_trial_instructions', {
  id: uuid('id').primaryKey().defaultRandom(),
  operation_id: uuid('operation_id').references(() => lab_trial_operations.id, { onDelete: 'cascade' }).notNull(),
  instruction_type: varchar('instruction_type', { length: 64 }).notNull(),
  sequence_no: integer('sequence_no').notNull(),
  params: jsonb('params').$type<Record<string, any>>().notNull().default(sql`'{}'::jsonb`),
  chemical_id: uuid('chemical_id').references(() => chemicals.id),
  color_id: uuid('color_id').references(() => colors.id),
  notes: text('notes'),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  unqSeq: unique('uq_lab_trial_instructions_seq').on(t.operation_id, t.sequence_no),
}));

export const lab_trial_attachments = pgTable('lab_trial_attachments', {
  id: uuid('id').primaryKey().defaultRandom(),
  trial_id: uuid('trial_id').references(() => lab_trials.id, { onDelete: 'cascade' }).notNull(),
  file_name: varchar('file_name', { length: 255 }).notNull(),
  file_type: varchar('file_type', { length: 128 }).notNull(),
  file_size: integer('file_size').notNull(),
  file_data: text('file_data').notNull(),
  uploaded_by: uuid('uploaded_by').references(() => users.id),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const labTrials = lab_trials;
export const labTrialProcesses = lab_trial_processes;
export const labTrialOperations = lab_trial_operations;
export const labTrialInstructions = lab_trial_instructions;
export const labTrialAttachments = lab_trial_attachments;

