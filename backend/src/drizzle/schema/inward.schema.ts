import { pgTable, uuid, varchar, numeric, timestamp, integer, text } from 'drizzle-orm/pg-core';
import { customers, weavers, qualities, colors } from './masters.schema';
import { users } from './security.schema';

export const inward_lots = pgTable('inward_lots', {
  id: uuid('id').primaryKey().defaultRandom(),
  parent_lot_id: uuid('parent_lot_id'),
  lot_id: varchar('lot_id', { length: 32 }).notNull().unique(),
  inward_type: varchar('inward_type', { length: 32 }).notNull(),
  voucher_number: varchar('voucher_number', { length: 64 }),
  challan_number: varchar('challan_number', { length: 64 }),
  lot_number: varchar('lot_number', { length: 64 }),
  group_code: varchar('group_code', { length: 64 }),
  inward_date: timestamp('inward_date', { withTimezone: true }).defaultNow(),
  sample_id: varchar('sample_id', { length: 64 }),
  customer_id: uuid('customer_id').references(() => customers.id),
  weaver_id: uuid('weaver_id').references(() => weavers.id),
  quality_id: uuid('quality_id').references(() => qualities.id),
  color_id: uuid('color_id').references(() => colors.id),
  glm: numeric('glm', { precision: 10, scale: 2 }),
  description: text('description'),
  remarks: text('remarks'),
  received_kg: numeric('received_kg', { precision: 14, scale: 3 }),
  received_takas: integer('received_takas'),
  total_received_meters: numeric('total_received_meters', { precision: 14, scale: 3 }),
  remaining_unassigned_meters: numeric('remaining_unassigned_meters', { precision: 14, scale: 3 }),
  status: varchar('status', { length: 32 }).notNull(),
  outward_status: varchar('outward_status', { length: 32 }).notNull().default('AVAILABLE'),
  created_by: uuid('created_by').references(() => users.id),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const inward_pieces = pgTable('inward_pieces', {
  id: uuid('id').primaryKey().defaultRandom(),
  lot_id: uuid('lot_id').references(() => inward_lots.id),
  piece_number: varchar('piece_number', { length: 64 }).notNull(),
  gross_weight_kg: numeric('gross_weight_kg', { precision: 12, scale: 3 }),
  tare_weight_kg: numeric('tare_weight_kg', { precision: 12, scale: 3 }),
  net_weight_kg: numeric('net_weight_kg', { precision: 12, scale: 3 }),
  measured_length_m: numeric('measured_length_m', { precision: 14, scale: 3 }),
  barcode: varchar('barcode', { length: 128 }).unique(),
  status: varchar('status', { length: 32 }).notNull(),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  // parent_piece_id is a self-reference, we add it later or using AnyColumn
  lineage_status: varchar('lineage_status', { length: 32 }).notNull().default('ACTIVE'),
});

export const shade_splits = pgTable('shade_splits', {
  id: uuid('id').primaryKey().defaultRandom(),
  lot_id: uuid('lot_id').references(() => inward_lots.id),
  color_id: uuid('color_id').references(() => colors.id),
  shade_code: varchar('shade_code', { length: 64 }).notNull(),
  allocated_meters: numeric('allocated_meters', { precision: 14, scale: 3 }).notNull(),
  remaining_meters: numeric('remaining_meters', { precision: 14, scale: 3 }).notNull(),
  status: varchar('status', { length: 32 }).notNull(),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const shade_split_pieces = pgTable('shade_split_pieces', {
  id: uuid('id').primaryKey().defaultRandom(),
  shade_split_id: uuid('shade_split_id').references(() => shade_splits.id, { onDelete: 'cascade' }).notNull(),
  piece_id: uuid('piece_id').references(() => inward_pieces.id).notNull(),
  allocated_meters: numeric('allocated_meters', { precision: 14, scale: 3 }).notNull(),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const lot_outward_transactions = pgTable('lot_outward_transactions', {
  id: uuid('id').primaryKey().defaultRandom(),
  lot_id: uuid('lot_id').references(() => inward_lots.id).notNull(),
  outward_date: timestamp('outward_date', { withTimezone: true }).notNull(),
  outward_takas: integer('outward_takas').notNull(),
  outward_meters: numeric('outward_meters', { precision: 14, scale: 3 }).notNull(),
  f_meters: numeric('f_meters', { precision: 14, scale: 3 }),
  s_meters: numeric('s_meters', { precision: 14, scale: 3 }),
  challan_number: varchar('challan_number', { length: 64 }),
  remarks: text('remarks'),
  import_batch_id: uuid('import_batch_id'),
  created_by: uuid('created_by').references(() => users.id),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

