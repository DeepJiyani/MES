import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { DRIZZLE } from '../src/drizzle/drizzle.module';
import * as labSchema from '../src/drizzle/schema/lab.schema';
import * as recipesSchema from '../src/drizzle/schema/recipes.schema';
import * as mastersSchema from '../src/drizzle/schema/masters.schema';
import * as chemicalsSchema from '../src/drizzle/schema/chemicals.schema';
import * as securitySchema from '../src/drizzle/schema/security.schema';
import { eq } from 'drizzle-orm';
import { JwtService } from '@nestjs/jwt';

describe('Lab Trial v2 Hierarchy E2E', () => {
  let app: INestApplication;
  let db: any;
  let authToken: string;
  let testUserId: string;

  // Master records
  let testQualityId: string;
  let testColorId: string;
  let testChemicalId: string;
  let testProcessId1: string;
  let testProcessId2: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();

    db = app.get(DRIZZLE);
    const jwtService = app.get(JwtService);

    // Ensure a test MILL_MASTER user exists
    const users = await db.select().from(securitySchema.users).where(eq(securitySchema.users.username, 'millmaster'));
    let user = users[0];
    if (!user) {
      const allUsers = await db.select().from(securitySchema.users);
      user = allUsers[0] || { id: '00000000-0000-0000-0000-000000000001', username: 'millmaster' };
    }
    testUserId = user.id;
    authToken = jwtService.sign({
      sub: user.id,
      username: user.username,
      role: 'MILL_MASTER',
      token_type: 'access',
    });

    const ts = Date.now();

    // Create unique test Quality
    const [q] = await db.insert(mastersSchema.qualities).values({
      quality_code: `QE2E${ts}`.slice(0, 16),
      quality_name: `E2E Quality ${ts}`,
    }).returning();
    testQualityId = q.id;

    // Create unique test Color
    const [c] = await db.insert(mastersSchema.colors).values({
      color_code: `CE2E${ts}`.slice(0, 16),
      color_name: `E2E Color ${ts}`,
    }).returning();
    testColorId = c.id;

    // Ensure test Chemical exists
    const chemicals = await db.select().from(chemicalsSchema.chemicals).limit(1);
    if (chemicals.length > 0) {
      testChemicalId = chemicals[0].id;
    } else {
      const [ch] = await db.insert(chemicalsSchema.chemicals).values({
        chemical_code: 'CHM-E2E-TEST',
        chemical_name: 'E2E Test Chemical',
        category: 'AUXILIARY',
      }).returning();
      testChemicalId = ch.id;
    }

    // Ensure at least two Processes exist
    const processes = await db.select().from(mastersSchema.processes).limit(2);
    if (processes.length >= 2) {
      testProcessId1 = processes[0].id;
      testProcessId2 = processes[1].id;
    } else {
      const [p1] = await db.insert(mastersSchema.processes).values({
        process_code: 'PRC-E2E-1',
        process_name: 'E2E Scouring',
        required_machine_class: 'JIGGER',
      }).returning();
      const [p2] = await db.insert(mastersSchema.processes).values({
        process_code: 'PRC-E2E-2',
        process_name: 'E2E Dyeing',
        required_machine_class: 'JIGGER',
      }).returning();
      testProcessId1 = p1.id;
      testProcessId2 = p2.id;
    }
  });

  afterAll(async () => {
    await app.close();
  });

  it('should execute the complete v2 Lab Trial lifecycle end-to-end', async () => {
    // 1. Create a new v2 Lab Trial
    const createTrialRes = await request(app.getHttpServer())
      .post('/lab-trials')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        quality_id: testQualityId,
        color_id: testColorId,
        target_color: 'Navy Blue E2E',
      })
      .expect(201);

    const trial = createTrialRes.body;
    expect(trial.id).toBeDefined();
    expect(trial.structure_version).toBe('v2');
    expect(trial.status).toBe('DRAFT');

    const trialId = trial.id;

    // 2. Add Main Process 1 (Scouring)
    const proc1Res = await request(app.getHttpServer())
      .post(`/lab-trials/${trialId}/processes`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        process_id: testProcessId1,
        notes: 'Initial scour',
      })
      .expect(201);

    const proc1 = proc1Res.body;
    expect(proc1.sequence_no).toBe(100);

    // 3. Add Main Process 2 (Dyeing)
    const proc2Res = await request(app.getHttpServer())
      .post(`/lab-trials/${trialId}/processes`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        process_id: testProcessId2,
        notes: 'Main dye step',
      })
      .expect(201);

    const proc2 = proc2Res.body;
    expect(proc2.sequence_no).toBe(200);

    // 4. Add Main Process 3 (Scouring AGAIN - same process_id, must not be deduplicated!)
    const proc3Res = await request(app.getHttpServer())
      .post(`/lab-trials/${trialId}/processes`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        process_id: testProcessId1,
        notes: 'Final wash scour',
      })
      .expect(201);

    const proc3 = proc3Res.body;
    expect(proc3.sequence_no).toBe(300);

    // Verify all 3 distinct processes are returned in nested tree
    const treeRes1 = await request(app.getHttpServer())
      .get(`/lab-trials/${trialId}/processes`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200);

    expect(treeRes1.body.length).toBe(3);
    expect(treeRes1.body[0].id).toBe(proc1.id);
    expect(treeRes1.body[1].id).toBe(proc2.id);
    expect(treeRes1.body[2].id).toBe(proc3.id);

    // 5. Add Operations to Main Process 1
    const op1Res = await request(app.getHttpServer())
      .post(`/lab-trials/${trialId}/processes/${proc1.id}/operations`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        operation_name: 'Chemical Preparation',
      })
      .expect(201);
    const op1 = op1Res.body;
    expect(op1.sequence_no).toBe(100);

    const op2Res = await request(app.getHttpServer())
      .post(`/lab-trials/${trialId}/processes/${proc1.id}/operations`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        operation_name: 'Hot Wash',
      })
      .expect(201);
    const op2 = op2Res.body;
    expect(op2.sequence_no).toBe(200);

    // Add Operation to Main Process 2
    const op3Res = await request(app.getHttpServer())
      .post(`/lab-trials/${trialId}/processes/${proc2.id}/operations`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        operation_name: 'Dye Bath Addition',
      })
      .expect(201);
    const op3 = op3Res.body;

    // Add Operation to Main Process 3
    const op4Res = await request(app.getHttpServer())
      .post(`/lab-trials/${trialId}/processes/${proc3.id}/operations`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        operation_name: 'Final Cold Wash',
      })
      .expect(201);
    const op4 = op4Res.body;

    // 6. Add Instructions
    // Op 1: ADD_CHEMICAL
    const inst1Res = await request(app.getHttpServer())
      .post(`/lab-trials/${trialId}/processes/${proc1.id}/operations/${op1.id}/instructions`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        instruction_type: 'ADD_CHEMICAL',
        chemical_id: testChemicalId,
        params: { dosage: '2.5', unit: 'g/L' },
        notes: 'Pre-dissolve before adding',
      })
      .expect(201);
    expect(inst1Res.body.instruction_type).toBe('ADD_CHEMICAL');

    // Op 1: DRAIN (DRAIN action has notes, 0 params)
    const instDrainRes = await request(app.getHttpServer())
      .post(`/lab-trials/${trialId}/processes/${proc1.id}/operations/${op1.id}/instructions`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        instruction_type: 'DRAIN',
        params: {},
        notes: 'Full drain to drain pit 1',
      })
      .expect(201);
    expect(instDrainRes.body.instruction_type).toBe('DRAIN');

    // Op 2: TEMPERATURE_RAMP
    await request(app.getHttpServer())
      .post(`/lab-trials/${trialId}/processes/${proc1.id}/operations/${op2.id}/instructions`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        instruction_type: 'TEMPERATURE_RAMP',
        params: { start_temp: '40', end_temp: '90', rise_rate: '2.0', rate_unit: '°C/min' },
      })
      .expect(201);

    // Op 2: HOLD
    await request(app.getHttpServer())
      .post(`/lab-trials/${trialId}/processes/${proc1.id}/operations/${op2.id}/instructions`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        instruction_type: 'HOLD',
        params: { duration: '20', time_unit: 'min', temperature: '90' },
      })
      .expect(201);

    // Op 3: ADD_COLOR_DYE
    await request(app.getHttpServer())
      .post(`/lab-trials/${trialId}/processes/${proc2.id}/operations/${op3.id}/instructions`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        instruction_type: 'ADD_COLOR_DYE',
        color_id: testColorId,
        params: { dosage: '1.2', unit: '%' },
      })
      .expect(201);

    // Op 4: COLD_WASH
    await request(app.getHttpServer())
      .post(`/lab-trials/${trialId}/processes/${proc3.id}/operations/${op4.id}/instructions`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        instruction_type: 'COLD_WASH',
        params: { duration: '10', time_unit: 'min' },
      })
      .expect(201);

    // 7. Test Reordering:
    // Reorder Main Processes: swap proc1 and proc2
    await request(app.getHttpServer())
      .put(`/lab-trials/${trialId}/processes/reorder`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        process_ids: [proc2.id, proc1.id, proc3.id],
      })
      .expect(200);

    const reorderedTree = await request(app.getHttpServer())
      .get(`/lab-trials/${trialId}/processes`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200);

    expect(reorderedTree.body[0].id).toBe(proc2.id);
    expect(reorderedTree.body[0].sequence_no).toBe(100);
    expect(reorderedTree.body[1].id).toBe(proc1.id);
    expect(reorderedTree.body[1].sequence_no).toBe(200);
    expect(reorderedTree.body[2].id).toBe(proc3.id);
    expect(reorderedTree.body[2].sequence_no).toBe(300);

    // Reorder Operations within proc1
    await request(app.getHttpServer())
      .put(`/lab-trials/${trialId}/processes/${proc1.id}/operations/reorder`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        operation_ids: [op2.id, op1.id],
      })
      .expect(200);

    const reorderedOpTree = await request(app.getHttpServer())
      .get(`/lab-trials/${trialId}/processes`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200);

    const proc1InTree = reorderedOpTree.body.find((p: any) => p.id === proc1.id);
    expect(proc1InTree.operations[0].id).toBe(op2.id);
    expect(proc1InTree.operations[0].sequence_no).toBe(100);
    expect(proc1InTree.operations[1].id).toBe(op1.id);
    expect(proc1InTree.operations[1].sequence_no).toBe(200);

    // 8. Submit for Approval
    const submitRes = await request(app.getHttpServer())
      .post(`/lab-trials/${trialId}/submit-for-approval`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({})
      .expect(201);

    expect(submitRes.body.status).toBe('PENDING');

    // 9. Approve Trial into Master Recipe
    const approveRes = await request(app.getHttpServer())
      .post(`/lab-trials/${trialId}/approve`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({})
      .expect(201);

    expect(approveRes.body.status).toBe('ACTIVE');
    expect(approveRes.body.recipe_id).toBeDefined();

    const [approvedTrial] = await db.select().from(labSchema.lab_trials).where(eq(labSchema.lab_trials.id, trialId));
    expect(approvedTrial.status).toBe('APPROVED');

    const recipeId = approveRes.body.id;

    // 10. Verify Master Recipe has parallel 3-level hierarchy
    const recipeTreeRes = await request(app.getHttpServer())
      .get(`/recipes/${recipeId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200);

    expect(recipeTreeRes.body.processes).toBeDefined();
    expect(recipeTreeRes.body.processes.length).toBe(3);

    // Verify source FK pointers exist in DB
    const recipeProcesses = await db
      .select()
      .from(recipesSchema.recipe_processes)
      .where(eq(recipesSchema.recipe_processes.recipe_id, recipeId));
    expect(recipeProcesses.length).toBe(3);
    expect(recipeProcesses[0].source_process_id).toBeDefined();

    const recipeOps = await db
      .select()
      .from(recipesSchema.recipe_operations);
    const linkedOps = recipeOps.filter((o: any) => recipeProcesses.some((p: any) => p.id === o.recipe_process_id));
    expect(linkedOps.length).toBe(4);
    expect(linkedOps[0].source_operation_id).toBeDefined();

    const recipeInsts = await db
      .select()
      .from(recipesSchema.recipe_instructions);
    const linkedInsts = recipeInsts.filter((i: any) => linkedOps.some((o: any) => o.id === i.operation_id));
    expect(linkedInsts.length).toBe(6);
    expect(linkedInsts[0].source_instruction_id).toBeDefined();

    // 11. Duplicate Recipe into a new Lab Trial
    const [dupColor] = await db.insert(mastersSchema.colors).values({
      color_code: `DCLR${Date.now()}`.slice(0, 16),
      color_name: `Duplicated Color ${Date.now()}`,
    }).returning();

    const dupRes = await request(app.getHttpServer())
      .post(`/recipes/${recipeId}/duplicate`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        color_id: dupColor.id,
        target_color: 'Duplicated Navy Blue',
      })
      .expect(201);

    const newTrial = dupRes.body;
    expect(newTrial.id).toBeDefined();
    expect(newTrial.structure_version).toBe('v2');
    expect(newTrial.target_color).toBe('Duplicated Navy Blue');

    // Verify duplicated trial has all 3 processes, 4 operations, and 6 instructions cloned
    const dupTreeRes = await request(app.getHttpServer())
      .get(`/lab-trials/${newTrial.id}/processes`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200);

    expect(dupTreeRes.body.length).toBe(3);
    const totalDupOps = dupTreeRes.body.reduce((acc: number, p: any) => acc + p.operations.length, 0);
    expect(totalDupOps).toBe(4);
    const totalDupInsts = dupTreeRes.body.reduce(
      (acc: number, p: any) => acc + p.operations.reduce((oAcc: number, o: any) => oAcc + o.instructions.length, 0),
      0
    );
    expect(totalDupInsts).toBe(6);

    // Clean up duplicated trial
    await db.delete(labSchema.lab_trials).where(eq(labSchema.lab_trials.id, newTrial.id));
  });
});
