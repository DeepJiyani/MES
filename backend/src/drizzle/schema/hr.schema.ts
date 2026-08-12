import { pgTable, uuid, varchar, text, numeric, date, boolean, timestamp } from 'drizzle-orm/pg-core';
import { roles } from './security.schema';

export const employees = pgTable('employees', {
  id: uuid('id').primaryKey().defaultRandom(),
  employee_code: varchar('employee_code', { length: 32 }).notNull().unique(),
  full_name: varchar('full_name', { length: 128 }).notNull(),
  phone: varchar('phone', { length: 32 }),
  email: varchar('email', { length: 255 }),
  role_id: uuid('role_id').references(() => roles.id),
  monthly_base_salary: numeric('monthly_base_salary', { precision: 14, scale: 2 }).notNull(),
  joining_date: date('joining_date'),
  status: varchar('status', { length: 32 }).notNull(),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const attendance = pgTable('attendance', {
  id: uuid('id').primaryKey().defaultRandom(),
  employee_id: uuid('employee_id').references(() => employees.id).notNull(),
  log_date: date('log_date').notNull(),
  status: varchar('status', { length: 16 }).notNull(),
  shift: varchar('shift', { length: 32 }),
  check_in: timestamp('check_in', { withTimezone: true }),
  check_out: timestamp('check_out', { withTimezone: true }),
  remarks: text('remarks'),
});

export const payroll = pgTable('payroll', {
  id: uuid('id').primaryKey().defaultRandom(),
  employee_id: uuid('employee_id').references(() => employees.id).notNull(),
  payroll_month: date('payroll_month').notNull(),
  base_salary: numeric('base_salary', { precision: 14, scale: 2 }).notNull(),
  attendance_ratio: numeric('attendance_ratio', { precision: 8, scale: 5 }),
  gross_salary: numeric('gross_salary', { precision: 14, scale: 2 }).notNull(),
  deductions: numeric('deductions', { precision: 14, scale: 2 }).default('0'),
  net_salary: numeric('net_salary', { precision: 14, scale: 2 }).notNull(),
  status: varchar('status', { length: 32 }).notNull(),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
