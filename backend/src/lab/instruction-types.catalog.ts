export interface InstructionTypeDefinition {
  requiredParams: string[];
  optionalParams?: string[];
  requiresChemicalId?: boolean;
  requiresColorId?: boolean;
}

export const INSTRUCTION_TYPE_CATALOG: Record<string, InstructionTypeDefinition> = {
  ADD_CHEMICAL: {
    requiredParams: ['dosage', 'unit'],
    requiresChemicalId: true,
  },
  ADD_COLOR_DYE: {
    requiredParams: ['dosage', 'unit'],
    requiresColorId: true,
  },
  TEMPERATURE_RAMP: {
    requiredParams: ['end_temp', 'rise_rate', 'rate_unit'],
    optionalParams: ['start_temp', 'duration', 'time_unit'],
  },
  HOLD: {
    requiredParams: ['duration', 'time_unit'],
    optionalParams: ['temperature'],
  },
  RUN: {
    requiredParams: ['duration', 'time_unit'],
  },
  TEMPERATURE: {
    requiredParams: ['value', 'unit'],
    optionalParams: ['duration', 'time_unit'],
  },
  FILL: {
    requiredParams: [],
    optionalParams: ['volume', 'unit'],
  },
  DRAIN: {
    requiredParams: [],
    // Note: DRAIN has no params. Use the instruction row's `notes` DB column for free-text context.
  },
  COLD_WASH: {
    requiredParams: ['time_unit'],
    optionalParams: ['duration', 'cycles'],
  },
  HOT_WASH: {
    requiredParams: [],
    optionalParams: ['temperature', 'duration', 'time_unit'],
  },
  PH_CHECK: {
    requiredParams: ['min_ph'],
    optionalParams: ['max_ph'],
  },
  SAMPLE_CHECK: {
    requiredParams: ['check_type'],
    optionalParams: ['notes'],
  },
  CUSTOM: {
    requiredParams: ['description'],
    optionalParams: ['extra_params'],
  },
};

export const VALID_INSTRUCTION_TYPES = Object.keys(INSTRUCTION_TYPE_CATALOG);
