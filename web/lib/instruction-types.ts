export interface InstructionTypeMeta {
  key: string;
  label: string;
  category: 'Chemical/Dye' | 'Thermal' | 'Machine/Run' | 'Bath/Wash' | 'Quality/Check' | 'Custom';
  badgeColor: string;
  description: string;
  requiresChemical?: boolean;
  requiresColor?: boolean;
}

export const INSTRUCTION_TYPES: Record<string, InstructionTypeMeta> = {
  ADD_CHEMICAL: {
    key: 'ADD_CHEMICAL',
    label: 'Add Chemical',
    category: 'Chemical/Dye',
    badgeColor: 'bg-blue-100 text-blue-800 border-blue-200',
    description: 'Dose a specific chemical with quantity and unit',
    requiresChemical: true,
  },
  ADD_COLOR_DYE: {
    key: 'ADD_COLOR_DYE',
    label: 'Add Color / Dye',
    category: 'Chemical/Dye',
    badgeColor: 'bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200',
    description: 'Dose a color or dye from Color Master with quantity and unit',
    requiresColor: true,
  },
  TEMPERATURE_RAMP: {
    key: 'TEMPERATURE_RAMP',
    label: 'Temperature Ramp',
    category: 'Thermal',
    badgeColor: 'bg-amber-100 text-amber-800 border-amber-200',
    description: 'Ramp temperature from start to end at a defined rate',
  },
  HOLD: {
    key: 'HOLD',
    label: 'Hold / Dwell',
    category: 'Thermal',
    badgeColor: 'bg-orange-100 text-orange-800 border-orange-200',
    description: 'Maintain steady temperature for a designated duration',
  },
  TEMPERATURE: {
    key: 'TEMPERATURE',
    label: 'Set Temperature',
    category: 'Thermal',
    badgeColor: 'bg-rose-100 text-rose-800 border-rose-200',
    description: 'Target bath temperature setpoint',
  },
  RUN: {
    key: 'RUN',
    label: 'Run / Agitate',
    category: 'Machine/Run',
    badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    description: 'Run machine circulation or agitation for duration',
  },
  FILL: {
    key: 'FILL',
    label: 'Fill Bath',
    category: 'Bath/Wash',
    badgeColor: 'bg-cyan-100 text-cyan-800 border-cyan-200',
    description: 'Fill liquor bath with designated volume',
  },
  DRAIN: {
    key: 'DRAIN',
    label: 'Drain Bath',
    category: 'Bath/Wash',
    badgeColor: 'bg-slate-100 text-slate-800 border-slate-200',
    description: 'Drain bath completely (use notes for drain instructions)',
  },
  COLD_WASH: {
    key: 'COLD_WASH',
    label: 'Cold Wash',
    category: 'Bath/Wash',
    badgeColor: 'bg-sky-100 text-sky-800 border-sky-200',
    description: 'Rinse with ambient cold water for duration or cycles',
  },
  HOT_WASH: {
    key: 'HOT_WASH',
    label: 'Hot Wash',
    category: 'Bath/Wash',
    badgeColor: 'bg-red-100 text-red-800 border-red-200',
    description: 'Rinse with hot water at specified temperature and duration',
  },
  PH_CHECK: {
    key: 'PH_CHECK',
    label: 'pH Check',
    category: 'Quality/Check',
    badgeColor: 'bg-purple-100 text-purple-800 border-purple-200',
    description: 'Verify liquor pH against target and tolerance',
  },
  SAMPLE_CHECK: {
    key: 'SAMPLE_CHECK',
    label: 'Sample Check',
    category: 'Quality/Check',
    badgeColor: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    description: 'Take lab swatch for shade or parameter verification',
  },
  CUSTOM: {
    key: 'CUSTOM',
    label: 'Custom / Other',
    category: 'Custom',
    badgeColor: 'bg-gray-100 text-gray-800 border-gray-200',
    description: 'Free-form instruction with custom parameters',
  },
};

export const COMMON_UNITS = ['g/L', '%', 'kg', 'g', 'ml/L', 'ppm'];
export const TIME_UNITS = ['min', 'sec', 'hr'];
export const TEMP_UNITS = ['°C', '°F'];
export const RAMP_RATE_UNITS = ['°C/min', '°F/min'];
export const VOLUME_UNITS = ['L', 'gal', 'kL'];
