import { RolesGuard } from './roles.guard';
import { Reflector } from '@nestjs/core';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { validate } from 'class-validator';
import { CreateInwardLotDto } from '../../inward/dto/create-inward-lot.dto';
import { CreateInwardPieceDto } from '../../inward/dto/create-inward-piece.dto';
import { CreateShadeSplitDto } from '../../inward/dto/create-shade-split.dto';
import { CreateLabTrialDto } from '../../lab/dto/create-lab-trial.dto';
import { CreateTrialStepDto } from '../../lab/dto/create-trial-step.dto';
import { CreateStepChemicalDto } from '../../lab/dto/create-step-chemical.dto';

describe('Phase 3.1 Contract & RBAC Tests', () => {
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

  describe('RBAC Matrix Contracts for Phase 3 Endpoints', () => {
    it('Inward Lot creation: allows GATE_CLERK and MILL_MASTER, denies LAB_ASSISTANT', () => {
      (reflector.getAllAndOverride as jest.Mock).mockReturnValue(['MILL_MASTER', 'GATE_CLERK']);

      expect(guard.canActivate(createMockContext('GATE_CLERK'))).toBe(true);
      expect(guard.canActivate(createMockContext('MILL_MASTER'))).toBe(true);
      expect(() => guard.canActivate(createMockContext('LAB_ASSISTANT'))).toThrow(ForbiddenException);
    });

    it('Lab Trial creation: allows LAB_ASSISTANT and MILL_MASTER, denies GATE_CLERK', () => {
      (reflector.getAllAndOverride as jest.Mock).mockReturnValue(['MILL_MASTER', 'LAB_ASSISTANT']);

      expect(guard.canActivate(createMockContext('LAB_ASSISTANT'))).toBe(true);
      expect(guard.canActivate(createMockContext('MILL_MASTER'))).toBe(true);
      expect(() => guard.canActivate(createMockContext('GATE_CLERK'))).toThrow(ForbiddenException);
    });

    it('Lab Trial Approval: allows MILL_MASTER ONLY, denies LAB_ASSISTANT & GATE_CLERK', () => {
      (reflector.getAllAndOverride as jest.Mock).mockReturnValue(['MILL_MASTER']);

      expect(guard.canActivate(createMockContext('MILL_MASTER'))).toBe(true);
      expect(() => guard.canActivate(createMockContext('LAB_ASSISTANT'))).toThrow(ForbiddenException);
      expect(() => guard.canActivate(createMockContext('GATE_CLERK'))).toThrow(ForbiddenException);
      expect(() => guard.canActivate(createMockContext('PRODUCTION_PLANNER'))).toThrow(ForbiddenException);
    });

    it('Recipe View: allows LAB_ASSISTANT, PRODUCTION_PLANNER, MILL_MASTER; denies GATE_CLERK', () => {
      (reflector.getAllAndOverride as jest.Mock).mockReturnValue([
        'MILL_MASTER', 'LAB_ASSISTANT', 'PRODUCTION_PLANNER', 'MACHINE_OPERATOR', 'DISPATCH_BILLING',
      ]);

      expect(guard.canActivate(createMockContext('MILL_MASTER'))).toBe(true);
      expect(guard.canActivate(createMockContext('LAB_ASSISTANT'))).toBe(true);
      expect(guard.canActivate(createMockContext('PRODUCTION_PLANNER'))).toBe(true);
      expect(() => guard.canActivate(createMockContext('GATE_CLERK'))).toThrow(ForbiddenException);
    });
  });

  describe('DTO Validation Contracts', () => {
    it('CreateInwardLotDto validates inward_type enum and UUIDs', async () => {
      const dto = new CreateInwardLotDto();
      dto.inward_type = 'INVALID_TYPE';
      dto.customer_id = 'not-a-uuid';
      dto.weaver_id = 'not-a-uuid';
      dto.quality_id = 'not-a-uuid';
      dto.total_received_meters = '1000';

      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
      const propertyNames = errors.map(e => e.property);
      expect(propertyNames).toContain('inward_type');
      expect(propertyNames).toContain('customer_id');
    });

    it('CreateStepChemicalDto validates unit is required and non-empty', async () => {
      const dto = new CreateStepChemicalDto();
      dto.chemical_id = '123e4567-e89b-12d3-a456-426614174000';
      dto.dosage = '5.0';
      dto.unit = '';

      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].property).toBe('unit');
    });

    it('CreateStepChemicalDto passes for valid and custom dynamic units (g/L, %, ppm, mg/L)', async () => {
      const dto = new CreateStepChemicalDto();
      dto.chemical_id = '123e4567-e89b-12d3-a456-426614174000';
      dto.dosage = '5.0';
      dto.unit = 'ppm';

      const errors = await validate(dto);
      expect(errors.length).toBe(0);
    });
  });
});
