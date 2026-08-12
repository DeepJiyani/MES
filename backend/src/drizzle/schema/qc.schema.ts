import { pgTable, uuid, varchar, text, timestamp, numeric } from 'drizzle-orm/pg-core';
import { programs, program_steps } from './programs.schema';
import { process_executions } from './execution.schema';
import { users } from './security.schema';
import { machines } from './masters.schema';

export const qc_records = pgTable('qc_records', {
  id: uuid('id').primaryKey().defaultRandom(),
  program_id: uuid('program_id').references(() => programs.id),
  process_execution_id: uuid('process_execution_id').references(() => process_executions.id),
  inspector_id: uuid('inspector_id').references(() => users.id),
  status: varchar('status', { length: 32 }).notNull(),
  defect_type: varchar('defect_type', { length: 128 }),
  damaged_meters: numeric('damaged_meters', { precision: 14, scale: 3 }),
  remarks: text('remarks'),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const rework_requests = pgTable('rework_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  program_id: uuid('program_id').references(() => programs.id),
  qc_record_id: uuid('qc_record_id').references(() => qc_records.id),
  rework_type: varchar('rework_type', { length: 64 }).notNull(),
  reason: text('reason').notNull(),
  requested_by: uuid('requested_by').references(() => users.id),
  approved_by: uuid('approved_by').references(() => users.id),
  status: varchar('status', { length: 32 }).notNull(),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  completed_at: timestamp('completed_at', { withTimezone: true }),
});

export const machine_breakdowns = pgTable('machine_breakdowns', {
  id: uuid('id').primaryKey().defaultRandom(),
  machine_id: uuid('machine_id').references(() => machines.id),
  program_step_id: uuid('program_step_id').references(() => program_steps.id),
  reported_by: uuid('reported_by').references(() => users.id),
  breakdown_type: varchar('breakdown_type', { length: 64 }).notNull(),
  description: text('description'),
  started_at: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  resolved_at: timestamp('resolved_at', { withTimezone: true }),
  status: varchar('status', { length: 32 }).notNull(),
  rerouted_to_machine_id: uuid('rerouted_to_machine_id').references(() => machines.id),
});
