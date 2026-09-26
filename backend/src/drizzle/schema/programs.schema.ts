import { pgTable, uuid, varchar, numeric, date, timestamp, integer, boolean, jsonb } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { inward_lots, inward_pieces, shade_splits } from './inward.schema';
import { recipes } from './recipes.schema';
import { users } from './security.schema';
import { processes } from './masters.schema';

export const programs = pgTable('programs', {
  id: uuid('id').primaryKey().defaultRandom(),
  program_id: varchar('program_id', { length: 32 }).notNull().unique(),
  lot_id: uuid('lot_id').references(() => inward_lots.id),
  shade_split_id: uuid('shade_split_id').references(() => shade_splits.id),
  recipe_id: uuid('recipe_id').references(() => recipes.id),
  assigned_shade_meters: numeric('assigned_shade_meters', { precision: 14, scale: 3 }),
  meters_used: numeric('meters_used', { precision: 14, scale: 3 }),
  number_of_rolls: integer('number_of_rolls'),
  expected_completion_date: date('expected_completion_date'),
  total_water_liters: numeric('total_water_liters', { precision: 14, scale: 3 }),
  total_fabric_weight_kg: numeric('total_fabric_weight_kg', { precision: 14, scale: 3 }),
  status: varchar('status', { length: 32 }).notNull(),
  priority: integer('priority').default(0),
  is_recipe_customized: boolean('is_recipe_customized').default(false),
  created_by: uuid('created_by').references(() => users.id),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  version: integer('version').notNull().default(1),
});

export const program_steps = pgTable('program_steps', {
  id: uuid('id').primaryKey().defaultRandom(),
  program_id: uuid('program_id').references(() => programs.id),
  sequence_no: integer('sequence_no').notNull(),
  process_id: uuid('process_id').references(() => processes.id),
  recipe_revision_no: integer('recipe_revision_no').notNull(),
  status: varchar('status', { length: 32 }).notNull(),
  required_machine_class: varchar('required_machine_class', { length: 64 }),
  started_at: timestamp('started_at', { withTimezone: true }),
  completed_at: timestamp('completed_at', { withTimezone: true }),
});

export const program_rolls = pgTable('program_rolls', {
  id: uuid('id').primaryKey().defaultRandom(),
  program_id: uuid('program_id').references(() => programs.id, { onDelete: 'cascade' }).notNull(),
  piece_id: uuid('piece_id').references(() => inward_pieces.id).notNull(),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const program_recipe_overrides = pgTable('program_recipe_overrides', {
  id: uuid('id').primaryKey().defaultRandom(),
  program_id: uuid('program_id').references(() => programs.id, { onDelete: 'cascade' }).notNull().unique(),
  master_recipe_id: uuid('master_recipe_id').references(() => recipes.id).notNull(),
  master_revision_no: integer('master_revision_no').notNull().default(1),
  custom_processes: jsonb('custom_processes').$type<any[]>().notNull(),
  modified_parameters: jsonb('modified_parameters').$type<any[]>().default(sql`'[]'::jsonb`),
  updated_by: uuid('updated_by').references(() => users.id),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const programRecipeOverrides = program_recipe_overrides;

