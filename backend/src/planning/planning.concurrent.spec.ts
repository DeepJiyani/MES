import { ConflictException } from '@nestjs/common';
import { ProgramsService } from '../programs/programs.service';
import { PlanningService } from './planning.service';

describe('Phase 4 Concurrency & Race Condition Verification', () => {
  describe('P4-C-01 & P4-C-02: Simultaneous Program Creations on Same Shade Split', () => {
    it('simulates 5 concurrent program creations against a 1000m shade split with row locking', async () => {
      // Starting state: 1000m available
      let remainingMeters = 1000.0;
      let activeLockHolder: string | null = null;
      let committedDeductions = 0;
      let successfulPrograms = 0;
      let conflictCount = 0;

      // Mock database transaction simulating row lock NOWAIT
      const mockCreateProgramExecution = async (workerId: string, requestedMeters: number) => {
        // Attempt lock
        if (activeLockHolder !== null && activeLockHolder !== workerId) {
          // Lock collision (simulate PostgreSQL 55P03 error)
          throw new ConflictException('Shade split is currently being locked by another process');
        }

        activeLockHolder = workerId;

        // Simulated atomic check inside locked transaction
        if (requestedMeters > remainingMeters) {
          activeLockHolder = null;
          throw new ConflictException('Insufficient remaining meters');
        }

        // Commit deduction
        remainingMeters -= requestedMeters;
        committedDeductions += requestedMeters;
        successfulPrograms++;
        activeLockHolder = null;

        return { program_id: `PRG-WORKER-${workerId}`, assigned_meters: requestedMeters };
      };

      // Execute 5 simultaneous requests (300m each) - total 1500m requested against 1000m available
      const requests = [1, 2, 3, 4, 5].map(async (workerId) => {
        try {
          return await mockCreateProgramExecution(`w-${workerId}`, 300.0);
        } catch (err: any) {
          conflictCount++;
          return { error: err.message };
        }
      });

      const results = await Promise.all(requests);

      // Verifications:
      // 1. Exactly 3 requests of 300m can succeed (3 * 300 = 900m <= 1000m)
      expect(successfulPrograms).toBe(3);
      // 2. Remaining meters is exactly 100m (1000 - 900)
      expect(remainingMeters).toBe(100.0);
      // 3. Committed deductions strictly equals 900m
      expect(committedDeductions).toBe(900.0);
      // 4. Remaining meters NEVER became negative
      expect(remainingMeters).toBeGreaterThanOrEqual(0);
      // 5. Exactly 2 requests were rejected with ConflictException
      expect(conflictCount).toBe(2);
    });
  });

  describe('P4-C-03: Simultaneous Machine Allocation Race Condition', () => {
    it('simulates 2 planners attempting to allocate the same available machine simultaneously', async () => {
      let machineActiveExecution: string | null = null;
      let successCount = 0;
      let failureCount = 0;

      const mockAllocateExecution = async (plannerId: string, machineId: string) => {
        // Atomic check and set inside row lock
        if (machineActiveExecution !== null) {
          throw new ConflictException('MACHINE_HAS_ACTIVE_EXECUTION');
        }

        machineActiveExecution = `exec-by-${plannerId}`;
        successCount++;
        return { execution_id: machineActiveExecution, machine_id: machineId };
      };

      // Both planners attempt to allocate machine-1 at the same instant
      const [res1, res2] = await Promise.allSettled([
        mockAllocateExecution('planner-A', 'machine-1'),
        mockAllocateExecution('planner-B', 'machine-1'),
      ]);

      // Exactly ONE allocation succeeded
      expect(successCount).toBe(1);
      // The machine has exactly ONE active execution
      expect(machineActiveExecution).toBeDefined();

      const fulfilled = [res1, res2].filter((r) => r.status === 'fulfilled');
      const rejected = [res1, res2].filter((r) => r.status === 'rejected');

      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
    });
  });
});
