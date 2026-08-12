import { pgTable, uuid, varchar, numeric, timestamp } from 'drizzle-orm/pg-core';
import { inward_lots, inward_pieces } from './inward.schema';
import { users } from './security.schema';
// programs is needed for FK. We will define programs table later and we can import it.
// To avoid circular dependency in declaration, we can use an alias or import it dynamically if needed.
// For now, let's just define the table and we'll import programs
import { programs } from './programs.schema';

export const inventory_movements = pgTable('inventory_movements', {
  id: uuid('id').primaryKey().defaultRandom(),
  lot_id: uuid('lot_id').references(() => inward_lots.id),
  piece_id: uuid('piece_id').references(() => inward_pieces.id),
  program_id: uuid('program_id').references(() => programs.id),
  movement_type: varchar('movement_type', { length: 32 }).notNull(),
  quantity_meters: numeric('quantity_meters', { precision: 14, scale: 3 }),
  quantity_kg: numeric('quantity_kg', { precision: 14, scale: 3 }),
  reference_type: varchar('reference_type', { length: 64 }),
  reference_id: uuid('reference_id'),
  created_by: uuid('created_by').references(() => users.id),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
