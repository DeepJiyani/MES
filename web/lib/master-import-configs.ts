/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  generateCustomerExcelTemplate,
  generateWeaverExcelTemplate,
  generateQualityExcelTemplate,
  generateColorExcelTemplate,
  generateChemicalExcelTemplate,
} from './excel-template';

export type MasterKey = 'customer' | 'weaver' | 'quality' | 'color' | 'chemical';

export interface ColumnDefinition {
  name: string;
  required: boolean;
  aliases?: string[];
  description?: string;
}

export interface PreviewColumn {
  key: string;
  label: string;
  render?: (value: any, row: any) => React.ReactNode;
}

export interface ParsedRowResult {
  rowNumber: number; // 1-indexed Excel row (row 2 is first data row)
  rawValues: Record<string, any>;
  previewData: Record<string, any>;
  recordPayload: Record<string, any> | null;
  status: 'VALID' | 'DUPLICATE' | 'ERROR';
  reasons: string[];
}

export interface MasterImportConfig {
  key: MasterKey;
  title: string;
  sheetName: string;
  apiEndpoint: string;
  fetchExistingEndpoint: string;
  downloadTemplate: () => void;
  expectedColumns: ColumnDefinition[];
  previewColumns: PreviewColumn[];
  primaryNameField: string;
  primaryCodeField: string;
  parseAndValidateRow: (
    rawRow: Record<string, any>,
    rowNumber: number,
    existingDbItems: any[],
    seenInFile: { names: Set<string>; codes: Set<string> }
  ) => ParsedRowResult;
}

/**
 * Normalizes header string to help match variations
 */
function normalizeHeader(header: string): string {
  return (header || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Extracts a value from a raw row by checking column name and any recognized aliases
 */
export function getRowValue(rawRow: Record<string, any>, colDef: ColumnDefinition): any {
  const rowKeys = Object.keys(rawRow);
  const targetKeys = [colDef.name, ...(colDef.aliases || [])];

  for (const target of targetKeys) {
    const normalizedTarget = normalizeHeader(target);
    for (const key of rowKeys) {
      if (normalizeHeader(key) === normalizedTarget) {
        const val = rawRow[key];
        if (val !== undefined && val !== null) {
          const str = String(val).trim();
          return str;
        }
      }
    }
  }
  return undefined;
}

// ----------------------------------------------------------------------
// 1. CUSTOMER CONFIG
// ----------------------------------------------------------------------
const customerConfig: MasterImportConfig = {
  key: 'customer',
  title: 'Customer Master',
  sheetName: 'Customers',
  apiEndpoint: '/customers/bulk-import',
  fetchExistingEndpoint: '/customers?all=true',
  downloadTemplate: generateCustomerExcelTemplate,
  expectedColumns: [
    { name: 'Company Name', required: true, aliases: ['Customer Name', 'Company', 'Customer', 'Party Name', 'Party', 'Client', 'Buyer'] },
    { name: 'Customer Code', required: false, aliases: ['Code', 'Cust Code'] },
    { name: 'Billing Address', required: false, aliases: ['Address', 'Billing', 'Registered Address'] },
    { name: 'Tax Identifier', required: false, aliases: ['GSTIN', 'GST', 'Tax ID', 'Tax Number'] },
    { name: 'Phone', required: false, aliases: ['Contact Number', 'Mobile', 'Telephone', 'Contact'] },
    { name: 'Email', required: false, aliases: ['Email Address', 'Mail'] },
    { name: 'Status', required: false, aliases: ['Active Status', 'State'] },
  ],
  previewColumns: [
    { key: 'company_name', label: 'Company Name' },
    { key: 'customer_code', label: 'Code' },
    { key: 'tax_identifier', label: 'GSTIN / Tax ID' },
    { key: 'phone', label: 'Phone' },
    { key: 'status', label: 'Status' },
  ],
  primaryNameField: 'company_name',
  primaryCodeField: 'customer_code',
  parseAndValidateRow: (rawRow, rowNumber, existingDbItems, seenInFile) => {
    const reasons: string[] = [];
    let isDuplicate = false;
    let isError = false;

    const companyName = getRowValue(rawRow, { name: 'Company Name', required: true, aliases: ['Customer Name', 'Company', 'Party Name'] }) || '';
    const customerCode = getRowValue(rawRow, { name: 'Customer Code', required: false, aliases: ['Code', 'Cust Code'] }) || '';
    const billingAddress = getRowValue(rawRow, { name: 'Billing Address', required: false, aliases: ['Address'] }) || '';
    const taxIdentifier = getRowValue(rawRow, { name: 'Tax Identifier', required: false, aliases: ['GSTIN', 'GST', 'Tax ID'] }) || '';
    const phone = getRowValue(rawRow, { name: 'Phone', required: false, aliases: ['Mobile', 'Contact'] }) || '';
    const email = getRowValue(rawRow, { name: 'Email', required: false, aliases: ['Email Address'] }) || '';
    const rawStatus = getRowValue(rawRow, { name: 'Status', required: false }) || 'ACTIVE';

    const statusUpper = rawStatus.toUpperCase().includes('DEACT') || rawStatus.toUpperCase() === 'INACTIVE'
      ? 'DEACTIVATED'
      : 'ACTIVE';

    // 1. Required field validation
    if (!companyName) {
      reasons.push('Company Name is required and cannot be blank.');
      isError = true;
    }

    const normName = companyName.toLowerCase();
    const normCode = customerCode.toLowerCase();

    // 2. Intra-file duplicate check (evaluated before DB check)
    if (companyName && seenInFile.names.has(normName)) {
      reasons.push(`Duplicate Company Name "${companyName}" found within this import file.`);
      isDuplicate = true;
    }
    if (customerCode && seenInFile.codes.has(normCode)) {
      reasons.push(`Duplicate Customer Code "${customerCode}" found within this import file.`);
      isDuplicate = true;
    }

    // 3. Database duplicate check
    if (companyName && !isDuplicate) {
      const dbMatchName = existingDbItems.find((item) => (item.company_name || '').toLowerCase() === normName);
      if (dbMatchName) {
        reasons.push(`Customer "${companyName}" already exists in the database (Code: ${dbMatchName.customer_code || 'N/A'}).`);
        isDuplicate = true;
      }
    }
    if (customerCode && !isDuplicate) {
      const dbMatchCode = existingDbItems.find((item) => (item.customer_code || '').toLowerCase() === normCode);
      if (dbMatchCode) {
        reasons.push(`Customer Code "${customerCode}" already exists in the database (${dbMatchCode.company_name || 'N/A'}).`);
        isDuplicate = true;
      }
    }

    if (companyName) seenInFile.names.add(normName);
    if (customerCode) seenInFile.codes.add(normCode);

    const status = isError ? 'ERROR' : isDuplicate ? 'DUPLICATE' : 'VALID';

    return {
      rowNumber,
      rawValues: rawRow,
      previewData: {
        company_name: companyName || '(Empty)',
        customer_code: customerCode || '(Auto-generated)',
        tax_identifier: taxIdentifier || '-',
        phone: phone || '-',
        status: statusUpper,
      },
      recordPayload: status === 'VALID' ? {
        company_name: companyName,
        customer_code: customerCode || undefined,
        billing_address: billingAddress || undefined,
        tax_identifier: taxIdentifier || undefined,
        phone: phone || undefined,
        email: email || undefined,
        status: statusUpper,
      } : null,
      status,
      reasons,
    };
  },
};

// ----------------------------------------------------------------------
// 2. WEAVER CONFIG
// ----------------------------------------------------------------------
const weaverConfig: MasterImportConfig = {
  key: 'weaver',
  title: 'Weaver Master',
  sheetName: 'Weavers',
  apiEndpoint: '/weavers/bulk-import',
  fetchExistingEndpoint: '/weavers?all=true',
  downloadTemplate: generateWeaverExcelTemplate,
  expectedColumns: [
    { name: 'Weaver Name', required: true, aliases: ['Name', 'Weaver', 'Mill Name', 'Weaving Mill', 'Supplier', 'Vendor'] },
    { name: 'Weaver Code', required: false, aliases: ['Code', 'Wvr Code'] },
    { name: 'Loom Type', required: false, aliases: ['Loom', 'Machinery'] },
    { name: 'City Cluster', required: false, aliases: ['City', 'Cluster', 'Location'] },
    { name: 'Quality Rating', required: false, aliases: ['Rating', 'Grade'] },
    { name: 'Specialties', required: false, aliases: ['Specialty', 'Fabric Types'] },
    { name: 'Notes', required: false, aliases: ['Remarks', 'Note', 'Comments'] },
    { name: 'Status', required: false, aliases: ['Active Status', 'State'] },
  ],
  previewColumns: [
    { key: 'weaver_name', label: 'Weaver Name' },
    { key: 'weaver_code', label: 'Code' },
    { key: 'loom_type', label: 'Loom Type' },
    { key: 'city_cluster', label: 'Cluster' },
    { key: 'quality_rating', label: 'Rating' },
    { key: 'status', label: 'Status' },
  ],
  primaryNameField: 'weaver_name',
  primaryCodeField: 'weaver_code',
  parseAndValidateRow: (rawRow, rowNumber, existingDbItems, seenInFile) => {
    const reasons: string[] = [];
    let isDuplicate = false;
    let isError = false;

    const weaverName = getRowValue(rawRow, { name: 'Weaver Name', required: true, aliases: ['Name', 'Weaver', 'Mill Name'] }) || '';
    const weaverCode = getRowValue(rawRow, { name: 'Weaver Code', required: false, aliases: ['Code', 'Wvr Code'] }) || '';
    const loomType = getRowValue(rawRow, { name: 'Loom Type', required: false, aliases: ['Loom'] }) || '';
    const cityCluster = getRowValue(rawRow, { name: 'City Cluster', required: false, aliases: ['City', 'Cluster'] }) || '';
    const qualityRating = getRowValue(rawRow, { name: 'Quality Rating', required: false, aliases: ['Rating', 'Grade'] }) || '';
    const specialties = getRowValue(rawRow, { name: 'Specialties', required: false, aliases: ['Specialty'] }) || '';
    const notes = getRowValue(rawRow, { name: 'Notes', required: false, aliases: ['Remarks'] }) || '';
    const rawStatus = getRowValue(rawRow, { name: 'Status', required: false }) || 'ACTIVE';

    const statusUpper = rawStatus.toUpperCase().includes('DEACT') || rawStatus.toUpperCase() === 'INACTIVE'
      ? 'DEACTIVATED'
      : 'ACTIVE';

    // 1. Required validation
    if (!weaverName) {
      reasons.push('Weaver Name is required and cannot be blank.');
      isError = true;
    }

    const normName = weaverName.toLowerCase();
    const normCode = weaverCode.toLowerCase();

    // 2. Intra-file duplicate check
    if (weaverName && seenInFile.names.has(normName)) {
      reasons.push(`Duplicate Weaver Name "${weaverName}" found within this import file.`);
      isDuplicate = true;
    }
    if (weaverCode && seenInFile.codes.has(normCode)) {
      reasons.push(`Duplicate Weaver Code "${weaverCode}" found within this import file.`);
      isDuplicate = true;
    }

    // 3. Database duplicate check
    if (weaverName && !isDuplicate) {
      const dbMatchName = existingDbItems.find((item) => (item.weaver_name || '').toLowerCase() === normName);
      if (dbMatchName) {
        reasons.push(`Weaver "${weaverName}" already exists in the database (Code: ${dbMatchName.weaver_code || 'N/A'}).`);
        isDuplicate = true;
      }
    }
    if (weaverCode && !isDuplicate) {
      const dbMatchCode = existingDbItems.find((item) => (item.weaver_code || '').toLowerCase() === normCode);
      if (dbMatchCode) {
        reasons.push(`Weaver Code "${weaverCode}" already exists in the database (${dbMatchCode.weaver_name || 'N/A'}).`);
        isDuplicate = true;
      }
    }

    if (weaverName) seenInFile.names.add(normName);
    if (weaverCode) seenInFile.codes.add(normCode);

    const status = isError ? 'ERROR' : isDuplicate ? 'DUPLICATE' : 'VALID';

    return {
      rowNumber,
      rawValues: rawRow,
      previewData: {
        weaver_name: weaverName || '(Empty)',
        weaver_code: weaverCode || '(Auto-generated)',
        loom_type: loomType || '-',
        city_cluster: cityCluster || '-',
        quality_rating: qualityRating || '-',
        status: statusUpper,
      },
      recordPayload: status === 'VALID' ? {
        weaver_name: weaverName,
        weaver_code: weaverCode || undefined,
        loom_type: loomType || undefined,
        city_cluster: cityCluster || undefined,
        quality_rating: qualityRating || undefined,
        specialties: specialties || undefined,
        notes: notes || undefined,
        status: statusUpper,
      } : null,
      status,
      reasons,
    };
  },
};

// ----------------------------------------------------------------------
// 3. QUALITY CONFIG
// ----------------------------------------------------------------------
const qualityConfig: MasterImportConfig = {
  key: 'quality',
  title: 'Quality Master',
  sheetName: 'Qualities',
  apiEndpoint: '/qualities/bulk-import',
  fetchExistingEndpoint: '/qualities?all=true',
  downloadTemplate: generateQualityExcelTemplate,
  expectedColumns: [
    { name: 'Quality Name', required: true, aliases: ['Name', 'Quality', 'Fabric Quality', 'Sort Name', 'Sort No', 'Quality / Sort', 'Item'] },
    { name: 'Quality Code', required: false, aliases: ['Code', 'Qlt Code'] },
    { name: 'Fabric Type', required: false, aliases: ['Fabric', 'Type', 'Fiber'] },
    { name: 'Construction', required: false, aliases: ['Weave Construction', 'Construction Spec'] },
    { name: 'Width', required: false, aliases: ['Width (inches)', 'Finished Width'] },
    { name: 'Weight GSM', required: false, aliases: ['GSM', 'Weight', 'Weight (GSM)'] },
    { name: 'Customer Scope', required: false, aliases: ['Scope', 'Visibility'] },
    { name: 'Assigned Customers', required: false, aliases: ['Customers', 'Allowed Customers'] },
    { name: 'Description', required: false, aliases: ['Remarks', 'Notes'] },
    { name: 'Status', required: false, aliases: ['Active Status', 'State'] },
  ],
  previewColumns: [
    { key: 'quality_name', label: 'Quality Name' },
    { key: 'quality_code', label: 'Code' },
    { key: 'fabric_type', label: 'Fabric' },
    { key: 'construction', label: 'Construction' },
    { key: 'weight_gsm', label: 'GSM' },
    { key: 'customer_scope', label: 'Scope' },
    { key: 'status', label: 'Status' },
  ],
  primaryNameField: 'quality_name',
  primaryCodeField: 'quality_code',
  parseAndValidateRow: (rawRow, rowNumber, existingDbItems, seenInFile) => {
    const reasons: string[] = [];
    let isDuplicate = false;
    let isError = false;

    const qualityName = getRowValue(rawRow, { name: 'Quality Name', required: true, aliases: ['Name', 'Quality'] }) || '';
    const qualityCode = getRowValue(rawRow, { name: 'Quality Code', required: false, aliases: ['Code', 'Qlt Code'] }) || '';
    const fabricType = getRowValue(rawRow, { name: 'Fabric Type', required: false, aliases: ['Fabric', 'Type'] }) || '';
    const construction = getRowValue(rawRow, { name: 'Construction', required: false }) || '';
    const rawWidth = getRowValue(rawRow, { name: 'Width', required: false, aliases: ['Width (inches)'] });
    const rawGsm = getRowValue(rawRow, { name: 'Weight GSM', required: false, aliases: ['GSM', 'Weight'] });
    const rawScope = getRowValue(rawRow, { name: 'Customer Scope', required: false, aliases: ['Scope'] }) || 'GLOBAL';
    const assignedCustomers = getRowValue(rawRow, { name: 'Assigned Customers', required: false, aliases: ['Customers'] }) || '';
    const description = getRowValue(rawRow, { name: 'Description', required: false, aliases: ['Remarks'] }) || '';
    const rawStatus = getRowValue(rawRow, { name: 'Status', required: false }) || 'ACTIVE';

    const statusUpper = rawStatus.toUpperCase().includes('DEACT') || rawStatus.toUpperCase() === 'INACTIVE'
      ? 'DEACTIVATED'
      : 'ACTIVE';

    // 1. Required validation
    if (!qualityName) {
      reasons.push('Quality Name is required and cannot be blank.');
      isError = true;
    }

    // Number conversions
    let widthNum: number | undefined;
    if (rawWidth !== undefined && rawWidth !== '') {
      widthNum = Number(rawWidth);
      if (isNaN(widthNum) || widthNum <= 0) {
        reasons.push(`Width must be a positive number (received "${rawWidth}").`);
        isError = true;
      }
    }

    let gsmNum: number | undefined;
    if (rawGsm !== undefined && rawGsm !== '') {
      gsmNum = Number(rawGsm);
      if (isNaN(gsmNum) || gsmNum <= 0) {
        reasons.push(`Weight GSM must be a positive number (received "${rawGsm}").`);
        isError = true;
      }
    }

    // Scope validation
    const scopeUpper = rawScope.toUpperCase().includes('SPECIFIC') || rawScope.toUpperCase() === 'CUSTOMER'
      ? 'CUSTOMER_SPECIFIC'
      : 'GLOBAL';

    if (scopeUpper === 'CUSTOMER_SPECIFIC' && !assignedCustomers) {
      reasons.push('When Customer Scope is CUSTOMER_SPECIFIC, Assigned Customers should list at least one customer.');
    }

    const normName = qualityName.toLowerCase();
    const normCode = qualityCode.toLowerCase();

    // 2. Intra-file duplicate check
    if (qualityName && seenInFile.names.has(normName)) {
      reasons.push(`Duplicate Quality Name "${qualityName}" found within this import file.`);
      isDuplicate = true;
    }
    if (qualityCode && seenInFile.codes.has(normCode)) {
      reasons.push(`Duplicate Quality Code "${qualityCode}" found within this import file.`);
      isDuplicate = true;
    }

    // 3. Database duplicate check
    if (qualityName && !isDuplicate) {
      const dbMatchName = existingDbItems.find((item) => (item.quality_name || '').toLowerCase() === normName);
      if (dbMatchName) {
        reasons.push(`Quality "${qualityName}" already exists in the database (Code: ${dbMatchName.quality_code || 'N/A'}).`);
        isDuplicate = true;
      }
    }
    if (qualityCode && !isDuplicate) {
      const dbMatchCode = existingDbItems.find((item) => (item.quality_code || '').toLowerCase() === normCode);
      if (dbMatchCode) {
        reasons.push(`Quality Code "${qualityCode}" already exists in the database (${dbMatchCode.quality_name || 'N/A'}).`);
        isDuplicate = true;
      }
    }

    if (qualityName) seenInFile.names.add(normName);
    if (qualityCode) seenInFile.codes.add(normCode);

    const status = isError ? 'ERROR' : isDuplicate ? 'DUPLICATE' : 'VALID';

    return {
      rowNumber,
      rawValues: rawRow,
      previewData: {
        quality_name: qualityName || '(Empty)',
        quality_code: qualityCode || '(Auto-generated)',
        fabric_type: fabricType || '-',
        construction: construction || '-',
        weight_gsm: gsmNum !== undefined ? `${gsmNum}` : '-',
        customer_scope: scopeUpper,
        status: statusUpper,
      },
      recordPayload: status === 'VALID' ? {
        quality_name: qualityName,
        quality_code: qualityCode || undefined,
        fabric_type: fabricType || undefined,
        construction: construction || undefined,
        width: widthNum,
        weight_gsm: gsmNum,
        customer_scope: scopeUpper,
        assigned_customers: assignedCustomers || undefined,
        description: description || undefined,
        status: statusUpper,
      } : null,
      status,
      reasons,
    };
  },
};

// ----------------------------------------------------------------------
// 4. COLOR CONFIG
// ----------------------------------------------------------------------
const colorConfig: MasterImportConfig = {
  key: 'color',
  title: 'Color Master',
  sheetName: 'Colors',
  apiEndpoint: '/colors/bulk-import',
  fetchExistingEndpoint: '/colors?all=true',
  downloadTemplate: generateColorExcelTemplate,
  expectedColumns: [
    { name: 'Color Name', required: true, aliases: ['Name', 'Color', 'Colour', 'Colour Name', 'Shade Name', 'Shade'] },
    { name: 'Color Code', required: false, aliases: ['Code', 'Clr Code', 'Shade Code'] },
    { name: 'Color Group', required: false, aliases: ['Group', 'Dye Class', 'Category'] },
    { name: 'Unit', required: false, aliases: ['UOM', 'Unit of Measure'] },
    { name: 'Description', required: false, aliases: ['Remarks', 'Notes'] },
    { name: 'Status', required: false, aliases: ['Active Status', 'State'] },
  ],
  previewColumns: [
    { key: 'color_name', label: 'Color Name' },
    { key: 'color_code', label: 'Code' },
    { key: 'color_group', label: 'Group' },
    { key: 'unit', label: 'Unit' },
    { key: 'status', label: 'Status' },
  ],
  primaryNameField: 'color_name',
  primaryCodeField: 'color_code',
  parseAndValidateRow: (rawRow, rowNumber, existingDbItems, seenInFile) => {
    const reasons: string[] = [];
    let isDuplicate = false;
    let isError = false;

    const colorName = getRowValue(rawRow, { name: 'Color Name', required: true, aliases: ['Name', 'Color', 'Shade Name'] }) || '';
    const colorCode = getRowValue(rawRow, { name: 'Color Code', required: false, aliases: ['Code', 'Clr Code'] }) || '';
    const colorGroup = getRowValue(rawRow, { name: 'Color Group', required: false, aliases: ['Group', 'Dye Class'] }) || '';
    const unit = getRowValue(rawRow, { name: 'Unit', required: false, aliases: ['UOM'] }) || 'KG';
    const description = getRowValue(rawRow, { name: 'Description', required: false, aliases: ['Remarks'] }) || '';
    const rawStatus = getRowValue(rawRow, { name: 'Status', required: false }) || 'ACTIVE';

    const statusUpper = rawStatus.toUpperCase().includes('DEACT') || rawStatus.toUpperCase() === 'INACTIVE'
      ? 'DEACTIVATED'
      : 'ACTIVE';

    // 1. Required validation
    if (!colorName) {
      reasons.push('Color Name is required and cannot be blank.');
      isError = true;
    }

    const normName = colorName.toLowerCase();
    const normCode = colorCode.toLowerCase();

    // 2. Intra-file duplicate check
    if (colorName && seenInFile.names.has(normName)) {
      reasons.push(`Duplicate Color Name "${colorName}" found within this import file.`);
      isDuplicate = true;
    }
    if (colorCode && seenInFile.codes.has(normCode)) {
      reasons.push(`Duplicate Color Code "${colorCode}" found within this import file.`);
      isDuplicate = true;
    }

    // 3. Database duplicate check
    if (colorName && !isDuplicate) {
      const dbMatchName = existingDbItems.find((item) => (item.color_name || '').toLowerCase() === normName);
      if (dbMatchName) {
        reasons.push(`Color "${colorName}" already exists in the database (Code: ${dbMatchName.color_code || 'N/A'}).`);
        isDuplicate = true;
      }
    }
    if (colorCode && !isDuplicate) {
      const dbMatchCode = existingDbItems.find((item) => (item.color_code || '').toLowerCase() === normCode);
      if (dbMatchCode) {
        reasons.push(`Color Code "${colorCode}" already exists in the database (${dbMatchCode.color_name || 'N/A'}).`);
        isDuplicate = true;
      }
    }

    if (colorName) seenInFile.names.add(normName);
    if (colorCode) seenInFile.codes.add(normCode);

    const status = isError ? 'ERROR' : isDuplicate ? 'DUPLICATE' : 'VALID';

    return {
      rowNumber,
      rawValues: rawRow,
      previewData: {
        color_name: colorName || '(Empty)',
        color_code: colorCode || '(Auto-generated)',
        color_group: colorGroup || '-',
        unit: unit || 'KG',
        status: statusUpper,
      },
      recordPayload: status === 'VALID' ? {
        color_name: colorName,
        color_code: colorCode || undefined,
        color_group: colorGroup || undefined,
        unit: unit || 'KG',
        description: description || undefined,
        status: statusUpper,
      } : null,
      status,
      reasons,
    };
  },
};

// ----------------------------------------------------------------------
// 5. CHEMICAL CONFIG
// ----------------------------------------------------------------------
const chemicalConfig: MasterImportConfig = {
  key: 'chemical',
  title: 'Chemical Master',
  sheetName: 'Chemicals',
  apiEndpoint: '/chemicals/bulk-import',
  fetchExistingEndpoint: '/chemicals?all=true',
  downloadTemplate: generateChemicalExcelTemplate,
  expectedColumns: [
    { name: 'Chemical Name', required: true, aliases: ['Name', 'Chemical', 'Item Name'] },
    { name: 'Chemical Code', required: false, aliases: ['Code', 'Chm Code'] },
    { name: 'Chemical Group', required: false, aliases: ['Group', 'Category', 'Functional Group'] },
    { name: 'Unit', required: false, aliases: ['UOM', 'Unit of Measure'] },
    { name: 'Color Code', required: false, aliases: ['Hex Code', 'Color Hex', 'Hex'] },
    { name: 'Color Tag', required: false, aliases: ['Tag', 'Color Name'] },
    { name: 'Visual Icon', required: false, aliases: ['Icon'] },
    { name: 'Status', required: false, aliases: ['Active Status', 'State'] },
  ],
  previewColumns: [
    { key: 'chemical_name', label: 'Chemical Name' },
    { key: 'chemical_code', label: 'Code' },
    { key: 'chemical_group', label: 'Group' },
    { key: 'unit', label: 'Unit' },
    { key: 'color_code', label: 'Color Hex' },
    { key: 'status', label: 'Status' },
  ],
  primaryNameField: 'chemical_name',
  primaryCodeField: 'chemical_code',
  parseAndValidateRow: (rawRow, rowNumber, existingDbItems, seenInFile) => {
    const reasons: string[] = [];
    let isDuplicate = false;
    let isError = false;

    const chemicalName = getRowValue(rawRow, { name: 'Chemical Name', required: true, aliases: ['Name', 'Chemical', 'Item Name'] }) || '';
    const chemicalCode = getRowValue(rawRow, { name: 'Chemical Code', required: false, aliases: ['Code', 'Chm Code'] }) || '';
    const chemicalGroup = getRowValue(rawRow, { name: 'Chemical Group', required: false, aliases: ['Group', 'Category'] }) || '';
    const unit = getRowValue(rawRow, { name: 'Unit', required: false, aliases: ['UOM'] }) || 'KG';
    const rawColorCode = getRowValue(rawRow, { name: 'Color Code', required: false, aliases: ['Hex Code', 'Color Hex'] }) || '';
    const colorTag = getRowValue(rawRow, { name: 'Color Tag', required: false, aliases: ['Tag'] }) || '';
    const visualIcon = getRowValue(rawRow, { name: 'Visual Icon', required: false, aliases: ['Icon'] }) || '';
    const rawStatus = getRowValue(rawRow, { name: 'Status', required: false }) || 'ACTIVE';

    const statusUpper = rawStatus.toUpperCase().includes('DEACT') || rawStatus.toUpperCase() === 'INACTIVE'
      ? 'DEACTIVATED'
      : 'ACTIVE';

    // 1. Required validation
    if (!chemicalName) {
      reasons.push('Chemical Name is required and cannot be blank.');
      isError = true;
    }

    // Color code format check
    let formattedColorCode = rawColorCode;
    if (rawColorCode) {
      const trimmedHex = rawColorCode.startsWith('#') ? rawColorCode : `#${rawColorCode}`;
      if (!/^#[0-9A-Fa-f]{6}$/.test(trimmedHex)) {
        reasons.push(`Invalid color code "${rawColorCode}". Must be a valid 6-character hex code (e.g. #3B82F6).`);
        isError = true;
      } else {
        formattedColorCode = trimmedHex.toUpperCase();
      }
    }

    const normName = chemicalName.toLowerCase();
    const normCode = chemicalCode.toLowerCase();

    // 2. Intra-file duplicate check
    if (chemicalName && seenInFile.names.has(normName)) {
      reasons.push(`Duplicate Chemical Name "${chemicalName}" found within this import file.`);
      isDuplicate = true;
    }
    if (chemicalCode && seenInFile.codes.has(normCode)) {
      reasons.push(`Duplicate Chemical Code "${chemicalCode}" found within this import file.`);
      isDuplicate = true;
    }

    // 3. Database duplicate check
    if (chemicalName && !isDuplicate) {
      const dbMatchName = existingDbItems.find((item) => (item.chemical_name || '').toLowerCase() === normName);
      if (dbMatchName) {
        reasons.push(`Chemical "${chemicalName}" already exists in the database (Code: ${dbMatchName.chemical_code || 'N/A'}).`);
        isDuplicate = true;
      }
    }
    if (chemicalCode && !isDuplicate) {
      const dbMatchCode = existingDbItems.find((item) => (item.chemical_code || '').toLowerCase() === normCode);
      if (dbMatchCode) {
        reasons.push(`Chemical Code "${chemicalCode}" already exists in the database (${dbMatchCode.chemical_name || 'N/A'}).`);
        isDuplicate = true;
      }
    }

    if (chemicalName) seenInFile.names.add(normName);
    if (chemicalCode) seenInFile.codes.add(normCode);

    const status = isError ? 'ERROR' : isDuplicate ? 'DUPLICATE' : 'VALID';

    return {
      rowNumber,
      rawValues: rawRow,
      previewData: {
        chemical_name: chemicalName || '(Empty)',
        chemical_code: chemicalCode || '(Auto-generated)',
        chemical_group: chemicalGroup || '-',
        unit: unit || 'KG',
        color_code: formattedColorCode || '-',
        status: statusUpper,
      },
      recordPayload: status === 'VALID' ? {
        chemical_name: chemicalName,
        chemical_code: chemicalCode || undefined,
        chemical_group: chemicalGroup || undefined,
        unit: unit || 'KG',
        color_code: formattedColorCode || undefined,
        color_tag: colorTag || undefined,
        visual_icon: visualIcon || undefined,
        status: statusUpper,
      } : null,
      status,
      reasons,
    };
  },
};

export const MASTER_IMPORT_CONFIGS: Record<MasterKey, MasterImportConfig> = {
  customer: customerConfig,
  weaver: weaverConfig,
  quality: qualityConfig,
  color: colorConfig,
  chemical: chemicalConfig,
};
