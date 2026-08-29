import { Injectable, Inject } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { eq, and, sql, gte, lte, inArray } from 'drizzle-orm';
import * as outwardSchema from '../drizzle/schema/outward.schema';
import * as hrSchema from '../drizzle/schema/hr.schema';

type Schema = typeof outwardSchema & typeof hrSchema;

@Injectable()
export class ReportsService {
  constructor(@Inject(DRIZZLE) private db: PostgresJsDatabase<Schema>) {}

  async getPnlReport(month: string) {
    // month format: YYYY-MM
    const startDate = `${month}-01`;
    // We assume max 31 days. Postgres date comparison is string-based for ISO strings
    const endDate = `${month}-31`;

    const outwardBills = await this.db.select().from(outwardSchema.outward_bills)
      .where(
        and(
          gte(outwardSchema.outward_bills.dispatch_date, startDate),
          lte(outwardSchema.outward_bills.dispatch_date, endDate)
        )
      );

    const payrolls = await this.db.select().from(hrSchema.payroll)
      .where(
        and(
          eq(hrSchema.payroll.payroll_month, startDate), // payroll_month is saved as YYYY-MM-01
          inArray(hrSchema.payroll.status, ['FINAL', 'PAID'])
        )
      );

    let grossEarnings = 0;
    for (const bill of outwardBills) {
      grossEarnings += parseFloat(bill.calculated_margin_amount as string);
    }

    let hrCost = 0;
    for (const p of payrolls) {
      hrCost += parseFloat(p.net_salary as string);
    }

    const netProfit = grossEarnings - hrCost;

    return {
      month,
      gross_earnings: Math.round(grossEarnings * 100) / 100,
      hr_cost: Math.round(hrCost * 100) / 100,
      net_profit: Math.round(netProfit * 100) / 100,
      bills_count: outwardBills.length,
      payrolls_count: payrolls.length,
    };
  }
}
