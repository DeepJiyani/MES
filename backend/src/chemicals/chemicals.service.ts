import { Injectable, Inject, NotFoundException, ConflictException, BadRequestException, OnModuleInit } from '@nestjs/common';
import { DRIZZLE } from '../drizzle/drizzle.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '../drizzle/schema/chemicals.schema';
import { eq, sql } from 'drizzle-orm';
import { CreateChemicalDto } from './dto/create-chemical.dto';
import { UpdateChemicalDto } from './dto/update-chemical.dto';
import { AuditService } from '../audit/audit.service';

import * as recipesSchema from '../drizzle/schema/recipes.schema';

@Injectable()
export class ChemicalsService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private db: PostgresJsDatabase<typeof schema & typeof recipesSchema>,
    private auditService: AuditService
  ) {}

  async onModuleInit() {
    try {
      await this.db.execute(sql`CREATE SEQUENCE IF NOT EXISTS chemical_code_seq START WITH 1 INCREMENT BY 1;`);
      await this.db.execute(sql`ALTER TABLE chemicals ADD COLUMN IF NOT EXISTS color_code varchar(32);`);
      await this.db.execute(sql`
        CREATE TABLE IF NOT EXISTS chemical_units (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          unit_name varchar(32) NOT NULL UNIQUE,
          description varchar(255),
          is_active boolean DEFAULT true,
          created_at timestamptz NOT NULL DEFAULT now()
        );
      `);
      const defaultUnits = ['%', 'ml/Kg', 'ml/ml', 'g/L', 'KG', 'kg', 'L', 'mL'];
      for (const u of defaultUnits) {
        await this.db.execute(sql`
          INSERT INTO chemical_units (unit_name)
          VALUES (${u})
          ON CONFLICT (unit_name) DO NOTHING;
        `);
      }
    } catch (err) {
      console.error('Failed to initialize chemicals table/sequence/units:', err);
    }
  }

  async findAllUnits() {
    const defaultUnits = [
      { id: '1', unit_name: '%' },
      { id: '2', unit_name: 'ml/Kg' },
      { id: '3', unit_name: 'ml/ml' },
      { id: '4', unit_name: 'g/L' },
      { id: '5', unit_name: 'KG' },
      { id: '6', unit_name: 'kg' },
      { id: '7', unit_name: 'L' },
      { id: '8', unit_name: 'mL' },
    ];

    try {
      const records = await this.db
        .select()
        .from(schema.chemicalUnits)
        .where(eq(schema.chemicalUnits.is_active, true))
        .orderBy(schema.chemicalUnits.created_at);

      if (!records || records.length === 0) {
        return defaultUnits;
      }
      return records;
    } catch {
      return defaultUnits;
    }
  }

  async createUnit(unitName: string, description?: string, userId?: string) {
    if (!unitName || !unitName.trim()) {
      throw new BadRequestException('Unit name cannot be empty');
    }

    const trimmed = unitName.trim();
    if (trimmed.length > 32) {
      throw new BadRequestException('Unit name must be 32 characters or fewer');
    }

    try {
      const existing = await this.db
        .select()
        .from(schema.chemicalUnits)
        .where(sql`UPPER(${schema.chemicalUnits.unit_name}) = ${trimmed.toUpperCase()}`);

      if (existing.length > 0) {
        throw new ConflictException(`Unit "${trimmed}" already exists`);
      }

      const result = await this.db
        .insert(schema.chemicalUnits)
        .values({
          unit_name: trimmed,
          description: description?.trim() || null,
        })
        .returning();

      if (userId) {
        try {
          await this.auditService.logTx(this.db as any, {
            userId,
            action: 'CREATE_CHEMICAL_UNIT',
            entityType: 'chemical_units',
            entityId: result[0].id,
            newData: result[0],
          });
        } catch {}
      }

      return result[0];
    } catch (error: any) {
      if (error instanceof ConflictException || error instanceof BadRequestException) {
        throw error;
      }
      if (error.code === '23505') {
        throw new ConflictException(`Unit "${trimmed}" already exists`);
      }
      throw error;
    }
  }


  async create(createDto: CreateChemicalDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      try {
        const seqResult = await tx.execute(sql`SELECT 'CHM-' || lpad(nextval('chemical_code_seq')::text, 6, '0') as code`);
        const generatedCode = (seqResult[0] as any).code as string;

        const payload = {
          ...createDto,
          color_code: createDto.color_code?.trim() || null,
          color_tag: createDto.color_tag?.trim() || null,
          chemical_code: generatedCode,
        };

        const result = await tx.insert(schema.chemicals).values(payload as any).returning();
        await this.auditService.logTx(tx, {
          userId,
          action: 'CREATE_CHEMICAL',
          entityType: 'chemicals',
          entityId: result[0].id,
          newData: result[0],
        });
        return result[0];
      } catch (error: any) {
        if (error.code === '23505') {
          throw new ConflictException('Chemical code/id already exists');
        }
        throw error;
      }
    });
  }

  async findAll() {
    return this.db.select().from(schema.chemicals);
  }

  async findOne(id: string) {
    const result = await this.db.select().from(schema.chemicals).where(eq(schema.chemicals.id, id));
    if (result.length === 0) throw new NotFoundException('Chemical not found');
    return result[0];
  }

  async update(id: string, updateDto: UpdateChemicalDto, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.chemicals).where(eq(schema.chemicals.id, id));
      if (existing.length === 0) throw new NotFoundException('Chemical not found');

      const updateData: any = { ...updateDto };
      if (updateDto.color_code !== undefined) {
        updateData.color_code = updateDto.color_code ? updateDto.color_code.trim() : null;
      }
      if (updateDto.color_tag !== undefined) {
        updateData.color_tag = updateDto.color_tag ? updateDto.color_tag.trim() : null;
      }

      try {
        const result = await tx.update(schema.chemicals)
          .set(updateData)
          .where(eq(schema.chemicals.id, id))
          .returning();

        await this.auditService.logTx(tx, {
          userId,
          action: 'UPDATE_CHEMICAL',
          entityType: 'chemicals',
          entityId: id,
          oldData: existing[0],
          newData: result[0],
        });

        return result[0];
      } catch (error: any) {
        if (error.code === '23505') {
          throw new ConflictException('Chemical code/id already exists');
        }
        throw error;
      }
    });
  }

  async deactivate(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.chemicals).where(eq(schema.chemicals.id, id));
      if (existing.length === 0) throw new NotFoundException('Chemical not found');

      const updateData: any = { is_active: false };

      const result = await tx.update(schema.chemicals)
        .set(updateData)
        .where(eq(schema.chemicals.id, id))
        .returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'DEACTIVATE_CHEMICAL',
        entityType: 'chemicals',
        entityId: id,
        oldData: existing[0],
        newData: result[0],
      });

      return result[0];
    });
  }

  async reactivate(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.chemicals).where(eq(schema.chemicals.id, id));
      if (existing.length === 0) throw new NotFoundException('Chemical not found');

      const updateData: any = { is_active: true };

      const result = await tx.update(schema.chemicals)
        .set(updateData)
        .where(eq(schema.chemicals.id, id))
        .returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'REACTIVATE_CHEMICAL',
        entityType: 'chemicals',
        entityId: id,
        oldData: existing[0],
        newData: result[0],
      });

      return result[0];
    });
  }

  async remove(id: string, userId: string) {
    return await this.db.transaction(async (tx) => {
      const existing = await tx.select().from(schema.chemicals).where(eq(schema.chemicals.id, id));
      if (existing.length === 0) throw new NotFoundException('Chemical not found');

      // Check references across chemical_transactions, recipe_chemicals
      const [chemTx, recipeChems] = await Promise.all([
        tx.select({ id: schema.chemical_transactions.id }).from(schema.chemical_transactions).where(eq(schema.chemical_transactions.chemical_id, id)),
        tx.select({ id: recipesSchema.recipe_chemicals.id }).from(recipesSchema.recipe_chemicals).where(eq(recipesSchema.recipe_chemicals.chemical_id, id)),
      ]);

      const refCounts: string[] = [];
      if (chemTx.length > 0) refCounts.push(`${chemTx.length} chemical transaction(s)`);
      if (recipeChems.length > 0) refCounts.push(`${recipeChems.length} recipe chemical usage(s)`);

      if (refCounts.length > 0) {
        throw new ConflictException(
          `Cannot delete chemical because it is referenced by ${refCounts.join(', ')}. Deactivate it instead.`
        );
      }

      const result = await tx.delete(schema.chemicals).where(eq(schema.chemicals.id, id)).returning();

      await this.auditService.logTx(tx, {
        userId,
        action: 'DELETE_CHEMICAL',
        entityType: 'chemicals',
        entityId: id,
        oldData: existing[0],
        newData: null,
      });

      return { success: true, message: 'Chemical deleted successfully', deleted: result[0] };
    });
  }
}
