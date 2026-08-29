export interface ProcessParameterDefinition {
  id: string;
  name: string;
  dataType: 'DECIMAL' | 'INTEGER' | 'PERCENTAGE' | 'DURATION' | 'TEXT' | 'BOOLEAN';
  unit: string;
  category: 'THERMAL' | 'TIME_SPEED' | 'CHEMICAL_BATH' | 'MECHANICAL' | 'DIMENSIONAL' | 'PHYSICAL';
  description: string;
  recommendedMachineClasses?: string[];
}

export const PARAMETER_CATEGORIES = [
  { id: 'THERMAL', label: 'Thermal & Temperature', color: 'text-amber-700 bg-amber-50 border-amber-200' },
  { id: 'TIME_SPEED', label: 'Time, Speed & Duration', color: 'text-blue-700 bg-blue-50 border-blue-200' },
  { id: 'CHEMICAL_BATH', label: 'Chemical Bath & Liquor', color: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
  { id: 'MECHANICAL', label: 'Mechanical & Pressure', color: 'text-purple-700 bg-purple-50 border-purple-200' },
  { id: 'DIMENSIONAL', label: 'Dimensional & Weight', color: 'text-indigo-700 bg-indigo-50 border-indigo-200' },
  { id: 'PHYSICAL', label: 'Physical Characteristics', color: 'text-slate-700 bg-slate-50 border-slate-200' },
] as const;

export const PROCESS_PARAMETER_CATALOG: ProcessParameterDefinition[] = [
  // --- THERMAL ---
  {
    id: 'TEMP_TARGET',
    name: 'Target Temperature',
    dataType: 'DECIMAL',
    unit: '°C',
    category: 'THERMAL',
    description: 'Target operating temperature for dye bath, stenter chamber, or dryer',
    recommendedMachineClasses: ['JET_DYEING', 'JIGGER', 'STENTER', 'DRYER', 'PADDING_MANGLE'],
  },
  {
    id: 'RAMP_RATE',
    name: 'Heating / Cooling Ramp Rate',
    dataType: 'DECIMAL',
    unit: '°C/min',
    category: 'THERMAL',
    description: 'Rate of temperature increase or decrease per minute',
    recommendedMachineClasses: ['JET_DYEING', 'JIGGER'],
  },
  {
    id: 'FLAME_INTENSITY',
    name: 'Burner Flame Intensity',
    dataType: 'DECIMAL',
    unit: 'mbar / %',
    category: 'THERMAL',
    description: 'Gas burner pressure and flame intensity for fabric surface singeing',
    recommendedMachineClasses: ['SINGEING'],
  },

  // --- TIME & SPEED ---
  {
    id: 'DWELL_TIME',
    name: 'Dwell / Hold Time',
    dataType: 'DECIMAL',
    unit: 'min',
    category: 'TIME_SPEED',
    description: 'Duration fabric remains at peak temperature or active reaction stage',
    recommendedMachineClasses: ['JET_DYEING', 'JIGGER', 'STENTER', 'DRYER', 'PADDING_MANGLE'],
  },
  {
    id: 'MACHINE_SPEED',
    name: 'Machine / Line Speed',
    dataType: 'DECIMAL',
    unit: 'm/min',
    category: 'TIME_SPEED',
    description: 'Fabric throughput velocity through the machine',
    recommendedMachineClasses: ['STENTER', 'PADDING_MANGLE', 'DRYER', 'CALENDER', 'COMPACTOR', 'SINGEING'],
  },
  {
    id: 'CYCLE_TIME',
    name: 'Total Cycle Time',
    dataType: 'DECIMAL',
    unit: 'min',
    category: 'TIME_SPEED',
    description: 'Total duration of the batch operation cycle',
    recommendedMachineClasses: ['JET_DYEING', 'JIGGER'],
  },

  // --- CHEMICAL & BATH ---
  {
    id: 'LIQUOR_RATIO',
    name: 'Liquor Ratio',
    dataType: 'TEXT',
    unit: '1:X',
    category: 'CHEMICAL_BATH',
    description: 'Ratio of fabric weight to water bath volume (e.g., 1:6, 1:8, 1:10)',
    recommendedMachineClasses: ['JET_DYEING', 'JIGGER'],
  },
  {
    id: 'PH_LEVEL',
    name: 'Bath pH Level',
    dataType: 'DECIMAL',
    unit: 'pH',
    category: 'CHEMICAL_BATH',
    description: 'Acidity or alkalinity target for dye exhaustion and chemical reaction',
    recommendedMachineClasses: ['JET_DYEING', 'JIGGER', 'PADDING_MANGLE'],
  },
  {
    id: 'PICKUP_PCT',
    name: 'Wet Pickup Percentage',
    dataType: 'DECIMAL',
    unit: '%',
    category: 'CHEMICAL_BATH',
    description: 'Percentage of chemical liquor absorbed by dry fabric weight',
    recommendedMachineClasses: ['PADDING_MANGLE', 'STENTER'],
  },
  {
    id: 'VISCOSITY',
    name: 'Print Paste Viscosity',
    dataType: 'DECIMAL',
    unit: 'dPa·s',
    category: 'CHEMICAL_BATH',
    description: 'Flow resistance of print paste/dye liquor for sharp definition',
    recommendedMachineClasses: [],
  },
  {
    id: 'COLOR_COMPOSITION',
    name: 'Color Composition',
    dataType: 'TEXT',
    unit: '% (Total 100%)',
    category: 'CHEMICAL_BATH',
    description: 'Multicomponent dye formulation ratio with individual dye percentages totaling exactly 100%',
    recommendedMachineClasses: ['JET_DYEING', 'JIGGER', 'PADDING_MANGLE'],
  },
  {
    id: 'WATER_FLOW_RATE',
    name: 'Wash Water Flow Rate',
    dataType: 'DECIMAL',
    unit: 'L/min',
    category: 'CHEMICAL_BATH',
    description: 'Counter-current fresh wash water flow rate for continuous rinsing',
    recommendedMachineClasses: ['JET_DYEING', 'JIGGER'],
  },

  // --- MECHANICAL ---
  {
    id: 'NOZZLE_PRESSURE',
    name: 'Nozzle / Pump Pressure',
    dataType: 'DECIMAL',
    unit: 'bar',
    category: 'MECHANICAL',
    description: 'Hydrodynamic jet nozzle pressure driving fabric circulation',
    recommendedMachineClasses: ['JET_DYEING'],
  },
  {
    id: 'PADDING_PRESSURE',
    name: 'Mangle / Nip Pressure',
    dataType: 'DECIMAL',
    unit: 'bar',
    category: 'MECHANICAL',
    description: 'Pneumatic roller squeezing pressure for uniform chemical application',
    recommendedMachineClasses: ['PADDING_MANGLE', 'STENTER'],
  },
  {
    id: 'CALENDER_PRESSURE',
    name: 'Calender Roll Pressure',
    dataType: 'DECIMAL',
    unit: 'kg/cm²',
    category: 'MECHANICAL',
    description: 'Hydraulic/mechanical roll pressure for smoothness, luster, or embossing',
    recommendedMachineClasses: ['CALENDER'],
  },
  {
    id: 'STEAM_PRESSURE',
    name: 'Steam Supply Pressure',
    dataType: 'DECIMAL',
    unit: 'bar',
    category: 'MECHANICAL',
    description: 'Operating steam pressure inside cylinders, steamers, or heat exchangers',
    recommendedMachineClasses: ['STENTER', 'DRYER', 'COMPACTOR'],
  },
  {
    id: 'TENSION_CONTROL',
    name: 'Fabric Tension Level',
    dataType: 'TEXT',
    unit: 'N / Level',
    category: 'MECHANICAL',
    description: 'Web tension setting to prevent fabric bowing, skewing, or distortion',
    recommendedMachineClasses: ['JIGGER', 'STENTER', 'CALENDER'],
  },

  // --- DIMENSIONAL & PHYSICAL ---
  {
    id: 'OVERFEED_PCT',
    name: 'Overfeed / Underfeed Percentage',
    dataType: 'DECIMAL',
    unit: '%',
    category: 'DIMENSIONAL',
    description: 'Fabric feed rate relative to chain speed to control lengthwise shrinkage',
    recommendedMachineClasses: ['STENTER', 'COMPACTOR', 'DRYER'],
  },
  {
    id: 'TARGET_WIDTH',
    name: 'Target Finished Width',
    dataType: 'DECIMAL',
    unit: 'inch',
    category: 'DIMENSIONAL',
    description: 'Target fabric width across pins/chains or compactor exit',
    recommendedMachineClasses: ['STENTER', 'COMPACTOR'],
  },
  {
    id: 'TARGET_GSM',
    name: 'Target Weight (GSM)',
    dataType: 'DECIMAL',
    unit: 'g/m²',
    category: 'DIMENSIONAL',
    description: 'Target fabric areal density after heat setting or compaction',
    recommendedMachineClasses: ['STENTER', 'COMPACTOR', 'CALENDER'],
  },
  {
    id: 'RESIDUAL_MOISTURE',
    name: 'Target Residual Moisture',
    dataType: 'DECIMAL',
    unit: '%',
    category: 'PHYSICAL',
    description: 'Target residual fabric moisture percentage leaving the dryer or stenter',
    recommendedMachineClasses: ['STENTER', 'DRYER', 'COMPACTOR'],
  },
];

export const PARAMETER_MAP: Record<string, ProcessParameterDefinition> = PROCESS_PARAMETER_CATALOG.reduce(
  (acc, param) => {
    acc[param.id] = param;
    return acc;
  },
  {} as Record<string, ProcessParameterDefinition>
);
