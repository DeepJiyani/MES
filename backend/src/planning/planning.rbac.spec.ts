import { RolesGuard } from '../common/guards/roles.guard';
import { Reflector } from '@nestjs/core';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { validate } from 'class-validator';
import { CreateProgramDto } from '../programs/dto/create-program.dto';
import { AllocateMachineDto } from './dto/allocate-machine.dto';
import { DeallocateMachineDto } from './dto/deallocate-machine.dto';

describe('Phase 4 RBAC & Contract Verification', () => {
  let guard: RolesGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = {
      getAllAndOverride: jest.fn(),
    } as unknown as Reflector;
    guard = new RolesGuard(reflector);
  });

  function createMockContext(userRole: string): ExecutionContext {
    return {
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: jest.fn().mockReturnValue({
        getRequest: () => ({ user: { role: userRole } }),
      }),
    } as unknown as ExecutionContext;
  }

  describe('RBAC Contracts for Phase 4 Endpoints', () => {
    it('POST /programs: allows MILL_MASTER and PRODUCTION_PLANNER; denies LAB_ASSISTANT and GATE_CLERK', () => {
      (reflector.getAllAndOverride as jest.Mock).mockReturnValue(['MILL_MASTER', 'PRODUCTION_PLANNER']);

      expect(guard.canActivate(createMockContext('MILL_MASTER'))).toBe(true);
      expect(guard.canActivate(createMockContext('PRODUCTION_PLANNER'))).toBe(true);
      expect(() => guard.canActivate(createMockContext('LAB_ASSISTANT'))).toThrow(ForbiddenException);
      expect(() => guard.canActivate(createMockContext('GATE_CLERK'))).toThrow(ForbiddenException);
      expect(() => guard.canActivate(createMockContext('MACHINE_OPERATOR'))).toThrow(ForbiddenException);
    });

    it('POST /planning/allocate: allows MILL_MASTER and PRODUCTION_PLANNER; denies MACHINE_OPERATOR', () => {
      (reflector.getAllAndOverride as jest.Mock).mockReturnValue(['MILL_MASTER', 'PRODUCTION_PLANNER']);

      expect(guard.canActivate(createMockContext('MILL_MASTER'))).toBe(true);
      expect(guard.canActivate(createMockContext('PRODUCTION_PLANNER'))).toBe(true);
      expect(() => guard.canActivate(createMockContext('MACHINE_OPERATOR'))).toThrow(ForbiddenException);
      expect(() => guard.canActivate(createMockContext('LAB_ASSISTANT'))).toThrow(ForbiddenException);
    });

    it('POST /planning/deallocate: allows MILL_MASTER and PRODUCTION_PLANNER; denies MACHINE_OPERATOR', () => {
      (reflector.getAllAndOverride as jest.Mock).mockReturnValue(['MILL_MASTER', 'PRODUCTION_PLANNER']);

      expect(guard.canActivate(createMockContext('MILL_MASTER'))).toBe(true);
      expect(guard.canActivate(createMockContext('PRODUCTION_PLANNER'))).toBe(true);
      expect(() => guard.canActivate(createMockContext('MACHINE_OPERATOR'))).toThrow(ForbiddenException);
    });

    it('GET /planning/kanban: allows MILL_MASTER, PRODUCTION_PLANNER, LAB_ASSISTANT, MACHINE_OPERATOR; denies GATE_CLERK, HR_ADMIN', () => {
      (reflector.getAllAndOverride as jest.Mock).mockReturnValue([
        'MILL_MASTER',
        'PRODUCTION_PLANNER',
        'LAB_ASSISTANT',
        'MACHINE_OPERATOR',
      ]);

      expect(guard.canActivate(createMockContext('MILL_MASTER'))).toBe(true);
      expect(guard.canActivate(createMockContext('PRODUCTION_PLANNER'))).toBe(true);
      expect(guard.canActivate(createMockContext('LAB_ASSISTANT'))).toBe(true);
      expect(guard.canActivate(createMockContext('MACHINE_OPERATOR'))).toBe(true);
      expect(() => guard.canActivate(createMockContext('GATE_CLERK'))).toThrow(ForbiddenException);
      expect(() => guard.canActivate(createMockContext('HR_ADMIN'))).toThrow(ForbiddenException);
    });
  });

  describe('DTO Validation Contracts for Phase 4', () => {
    const validUuid1 = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11';
    const validUuid2 = 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22';

    it('CreateProgramDto requires valid UUIDs, positive number string, and date', async () => {
      const dto = new CreateProgramDto();
      dto.shade_split_id = 'not-a-uuid';
      dto.recipe_id = 'not-a-uuid';
      dto.assigned_shade_meters = 'invalid';
      dto.expected_completion_date = 'invalid-date';

      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);

      const valid = new CreateProgramDto();
      valid.shade_split_id = validUuid1;
      valid.recipe_id = validUuid2;
      valid.assigned_shade_meters = '500.000';
      valid.expected_completion_date = '2026-09-01';

      const validErrors = await validate(valid);
      expect(validErrors.length).toBe(0);
    });

    it('AllocateMachineDto requires valid UUIDs', async () => {
      const dto = new AllocateMachineDto();
      dto.program_step_id = 'not-a-uuid';
      dto.machine_id = 'not-a-uuid';

      const errors = await validate(dto);
      expect(errors.length).toBe(2);

      const valid = new AllocateMachineDto();
      valid.program_step_id = validUuid1;
      valid.machine_id = validUuid2;
      const validErrors = await validate(valid);
      expect(validErrors.length).toBe(0);
    });

    it('DeallocateMachineDto requires valid execution_id UUID', async () => {
      const dto = new DeallocateMachineDto();
      dto.execution_id = 'bad-uuid';
      const errors = await validate(dto);
      expect(errors.length).toBe(1);

      const valid = new DeallocateMachineDto();
      valid.execution_id = validUuid1;
      const validErrors = await validate(valid);
      expect(validErrors.length).toBe(0);
    });
  });
});
