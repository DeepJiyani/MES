import { pgTable, uuid, varchar, text, timestamp, numeric } from 'drizzle-orm/pg-core';
import { program_steps } from './programs.schema';
import { machines } from './masters.schema';
import { users } from './security.schema';
import { inward_pieces } from './inward.schema';

export const process_executions = pgTable('process_executions', {
  id: uuid('id').primaryKey().defaultRandom(),
  program_step_id: uuid('program_step_id').references(() => program_steps.id),
  machine_id: uuid('machine_id').references(() => machines.id),
  operator_id: uuid('operator_id').references(() => users.id),
  started_at: timestamp('started_at', { withTimezone: true }),
  completed_at: timestamp('completed_at', { withTimezone: true }),
  actual_temperature: numeric('actual_temperature', { precision: 8, scale: 2 }),
  actual_speed: numeric('actual_speed', { precision: 10, scale: 3 }),
  input_meters: numeric('input_meters', { precision: 14, scale: 3 }),
  output_meters: numeric('output_meters', { precision: 14, scale: 3 }),
  status: varchar('status', { length: 32 }).notNull(),
  notes: text('notes'),
});

export const execution_pieces = pgTable('execution_pieces', {
  id: uuid('id').primaryKey().defaultRandom(),
  execution_id: uuid('execution_id').references(() => process_executions.id),
  piece_id: uuid('piece_id').references(() => inward_pieces.id),
  input_length_m: numeric('input_length_m', { precision: 14, scale: 3 }),
  output_length_m: numeric('output_length_m', { precision: 14, scale: 3 }),
  input_weight_kg: numeric('input_weight_kg', { precision: 12, scale: 3 }),
  output_weight_kg: numeric('output_weight_kg', { precision: 12, scale: 3 }),
  status: varchar('status', { length: 32 }).notNull(),
  scanned_at: timestamp('scanned_at', { withTimezone: true }),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
