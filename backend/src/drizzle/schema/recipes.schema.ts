import { pgTable, uuid, varchar, integer, numeric, timestamp, jsonb, text } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { customers, weavers, qualities, colors, processes, sub_processes } from './masters.schema';
import { users } from './security.schema';
import { lab_trials, lab_trial_processes, lab_trial_operations, lab_trial_instructions } from './lab.schema';
import { chemicals } from './chemicals.schema';

export const recipes = pgTable('recipes', {
  id: uuid('id').primaryKey().defaultRandom(),
  recipe_id: varchar('recipe_id', { length: 32 }).notNull().unique(),
  customer_id: uuid('customer_id').references(() => customers.id),
  weaver_id: uuid('weaver_id').references(() => weavers.id),
  quality_id: uuid('quality_id').references(() => qualities.id),
  color_id: uuid('color_id').references(() => colors.id),
  revision_no: integer('revision_no').notNull(),
  status: varchar('status', { length: 32 }).notNull(),
  approved_by: uuid('approved_by').references(() => users.id),
  approved_at: timestamp('approved_at', { withTimezone: true }),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const recipe_steps = pgTable('recipe_steps', {
  id: uuid('id').primaryKey().defaultRandom(),
  recipe_id: uuid('recipe_id').references(() => recipes.id),
  revision_no: integer('revision_no').notNull(),
  sequence_no: integer('sequence_no').notNull(),
  process_id: uuid('process_id').references(() => processes.id),
  temperature_target: numeric('temperature_target', { precision: 8, scale: 2 }),
  ramp_rate: numeric('ramp_rate', { precision: 8, scale: 3 }),
  dwell_time: numeric('dwell_time', { precision: 10, scale: 2 }),
  gsm: numeric('gsm', { precision: 10, scale: 2 }),
  glm: numeric('glm', { precision: 10, scale: 2 }),
  technical_parameters: jsonb('technical_parameters').$type<Record<string, string>[]>().default(sql`'[]'::jsonb`),
  lab_trial_id: uuid('lab_trial_id').references(() => lab_trials.id),
});

export const recipe_chemicals = pgTable('recipe_chemicals', {
  id: uuid('id').primaryKey().defaultRandom(),
  recipe_step_id: uuid('recipe_step_id').references(() => recipe_steps.id),
  chemical_id: uuid('chemical_id').references(() => chemicals.id),
  dosage: numeric('dosage', { precision: 12, scale: 3 }).notNull(),
  unit: varchar('unit', { length: 32 }).notNull(),
});

export const recipe_colors = pgTable('recipe_colors', {
  id: uuid('id').primaryKey().defaultRandom(),
  recipe_step_id: uuid('recipe_step_id').references(() => recipe_steps.id),
  color_id: uuid('color_id').references(() => colors.id),
  dosage: numeric('dosage', { precision: 12, scale: 3 }).notNull(),
  unit: varchar('unit', { length: 32 }).notNull(),
});

export const recipe_step_sub_processes = pgTable('recipe_step_sub_processes', {
  id: uuid('id').primaryKey().defaultRandom(),
  recipe_step_id: uuid('recipe_step_id').references(() => recipe_steps.id, { onDelete: 'cascade' }).notNull(),
  sub_process_id: uuid('sub_process_id').references(() => sub_processes.id),
  sub_process_name: varchar('sub_process_name', { length: 128 }).notNull(),
  sequence_no: integer('sequence_no').notNull(),
  temperature_target: numeric('temperature_target', { precision: 8, scale: 2 }),
  dwell_time: numeric('dwell_time', { precision: 10, scale: 2 }),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const recipe_step_sub_process_chemicals = pgTable('recipe_step_sub_process_chemicals', {
  id: uuid('id').primaryKey().defaultRandom(),
  sub_process_step_id: uuid('sub_process_step_id').references(() => recipe_step_sub_processes.id, { onDelete: 'cascade' }).notNull(),
  chemical_id: uuid('chemical_id').references(() => chemicals.id).notNull(),
  dosage: numeric('dosage', { precision: 12, scale: 3 }).notNull(),
  unit: varchar('unit', { length: 32 }).notNull(),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const recipeStepSubProcesses = recipe_step_sub_processes;
export const recipeStepSubProcessChemicals = recipe_step_sub_process_chemicals;

export const recipe_processes = pgTable('recipe_processes', {
  id: uuid('id').primaryKey().defaultRandom(),
  recipe_id: uuid('recipe_id').references(() => recipes.id, { onDelete: 'cascade' }).notNull(),
  source_process_id: uuid('source_process_id').references(() => lab_trial_processes.id, { onDelete: 'set null' }),
  process_id: uuid('process_id').references(() => processes.id).notNull(),
  sequence_no: integer('sequence_no').notNull(),
  notes: text('notes'),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const recipe_operations = pgTable('recipe_operations', {
  id: uuid('id').primaryKey().defaultRandom(),
  recipe_process_id: uuid('recipe_process_id').references(() => recipe_processes.id, { onDelete: 'cascade' }).notNull(),
  source_operation_id: uuid('source_operation_id').references(() => lab_trial_operations.id, { onDelete: 'set null' }),
  operation_name: varchar('operation_name', { length: 128 }).notNull(),
  operation_type_id: uuid('operation_type_id').references(() => sub_processes.id),
  sequence_no: integer('sequence_no').notNull(),
  notes: text('notes'),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const recipe_instructions = pgTable('recipe_instructions', {
  id: uuid('id').primaryKey().defaultRandom(),
  operation_id: uuid('operation_id').references(() => recipe_operations.id, { onDelete: 'cascade' }).notNull(),
  source_instruction_id: uuid('source_instruction_id').references(() => lab_trial_instructions.id, { onDelete: 'set null' }),
  instruction_type: varchar('instruction_type', { length: 64 }).notNull(),
  sequence_no: integer('sequence_no').notNull(),
  params: jsonb('params').$type<Record<string, any>>().notNull().default(sql`'{}'::jsonb`),
  chemical_id: uuid('chemical_id').references(() => chemicals.id),
  color_id: uuid('color_id').references(() => colors.id),
  notes: text('notes'),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const recipeProcesses = recipe_processes;
export const recipeOperations = recipe_operations;
export const recipeInstructions = recipe_instructions;

