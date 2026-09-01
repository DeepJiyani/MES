import { pgTable, uuid, varchar, text, boolean, numeric, timestamp, integer, jsonb } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const customers = pgTable('customers', {
  id: uuid('id').primaryKey().defaultRandom(),
  customer_code: varchar('customer_code', { length: 32 }).notNull().unique(),
  company_name: varchar('company_name', { length: 128 }).notNull(),
  billing_address: text('billing_address').notNull(),
  tax_identifier: varchar('tax_identifier', { length: 64 }).unique(),
  phone: varchar('phone', { length: 32 }),
  email: varchar('email', { length: 255 }),
  is_active: boolean('is_active').default(true),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const weavers = pgTable('weavers', {
  id: uuid('id').primaryKey().defaultRandom(),
  weaver_code: varchar('weaver_code', { length: 32 }).notNull().unique(),
  weaver_name: varchar('weaver_name', { length: 128 }).notNull(),
  loom_type: varchar('loom_type', { length: 64 }).notNull(),
  city_cluster: varchar('city_cluster', { length: 64 }).notNull(),
  specialties: text('specialties'),
  quality_rating: varchar('quality_rating', { length: 16 }),
  notes: text('notes'),
  is_active: boolean('is_active').default(true),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const qualities = pgTable('qualities', {
  id: uuid('id').primaryKey().defaultRandom(),
  quality_code: varchar('quality_code', { length: 32 }).notNull().unique(),
  quality_name: varchar('quality_name', { length: 128 }).notNull(),
  fiber_type: varchar('fiber_type', { length: 64 }),
  construction: varchar('construction', { length: 128 }),
  width: numeric('width', { precision: 10, scale: 2 }),
  weight_gsm: numeric('weight_gsm', { precision: 10, scale: 2 }),
  description: text('description'),
  is_active: boolean('is_active').default(true),
});

export const colors = pgTable('colors', {
  id: uuid('id').primaryKey().defaultRandom(),
  color_code: varchar('color_code', { length: 64 }).notNull().unique(),
  color_name: varchar('color_name', { length: 128 }).notNull(),
  description: text('description'),
  is_active: boolean('is_active').default(true),
});

export const machines = pgTable('machines', {
  id: uuid('id').primaryKey().defaultRandom(),
  workstation_id: varchar('workstation_id', { length: 32 }).notNull().unique(),
  machine_name: varchar('machine_name', { length: 64 }).notNull(),
  machine_class: varchar('machine_class', { length: 64 }).notNull(),
  min_capacity_kg: numeric('min_capacity_kg', { precision: 10, scale: 2 }).notNull(),
  max_capacity_kg: numeric('max_capacity_kg', { precision: 10, scale: 2 }).notNull(),
  kanban_column_order: integer('kanban_column_order').notNull(),
  is_operational: boolean('is_operational').default(true),
  status: varchar('status', { length: 32 }).notNull(),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  version: integer('version').notNull().default(1),
});

export const processes = pgTable('processes', {
  id: uuid('id').primaryKey().defaultRandom(),
  process_code: varchar('process_code', { length: 32 }).notNull().unique(),
  process_name: varchar('process_name', { length: 128 }).notNull(),
  required_machine_class: varchar('required_machine_class', { length: 64 }).notNull(),
  primary_objective: text('primary_objective'),
  visual_icon: varchar('visual_icon', { length: 128 }),
  applicable_parameters: jsonb('applicable_parameters').$type<string[]>().default(sql`'[]'::jsonb`),
  is_active: boolean('is_active').default(true),
});

export const machineClasses = pgTable('machine_classes', {
  id: uuid('id').primaryKey().defaultRandom(),
  class_name: varchar('class_name', { length: 64 }).notNull().unique(),
  description: text('description'),
  is_active: boolean('is_active').default(true),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const technicalParameters = pgTable('technical_parameters', {
  id: varchar('id', { length: 64 }).primaryKey(),
  name: varchar('name', { length: 128 }).notNull().unique(),
  unit: varchar('unit', { length: 32 }).notNull(),
  data_type: varchar('data_type', { length: 32 }).default('DECIMAL'),
  category: varchar('category', { length: 32 }).default('MECHANICAL'),
  description: text('description'),
  is_custom: boolean('is_custom').default(true),
  is_active: boolean('is_active').default(true),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const defectTypes = pgTable('defect_types', {
  id: uuid('id').primaryKey().defaultRandom(),
  type_name: varchar('type_name', { length: 128 }).notNull().unique(),
  description: text('description'),
  is_active: boolean('is_active').default(true),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const appSettings = pgTable('app_settings', {
  key: varchar('key', { length: 64 }).primaryKey(),
  value: jsonb('value').notNull(),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const loomTypes = pgTable('loom_types', {
  id: uuid('id').primaryKey().defaultRandom(),
  type_name: varchar('type_name', { length: 64 }).notNull().unique(),
  description: text('description'),
  is_active: boolean('is_active').default(true),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const qualityRatings = pgTable('quality_ratings', {
  id: uuid('id').primaryKey().defaultRandom(),
  rating_name: varchar('rating_name', { length: 32 }).notNull().unique(),
  description: text('description'),
  is_active: boolean('is_active').default(true),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const fabricTypes = pgTable('fabric_types', {
  id: uuid('id').primaryKey().defaultRandom(),
  type_name: varchar('type_name', { length: 64 }).notNull().unique(),
  description: text('description'),
  is_active: boolean('is_active').default(true),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});


