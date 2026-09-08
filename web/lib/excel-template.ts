import * as XLSX from 'xlsx';

export function generateInwardExcelTemplate() {
  const dataRows = [
    {
      'Lot Import Date': '11/08/2026',
      'Group Code': 'VJS',
      'Customer': 'Apex Textiles',
      'Weaver': 'Metro Weaving',
      'Quality': 'Cotton 40s Twill',
      'GSM': 180,
      'GLM': 270,
      'Challan Number': 'CH-2026-101',
      'Lot Number': 'LOT-A1',
      'Received Meters': 1200,
      'Received KGs': 324,
      'Received Takas': 12,
      'Description': 'First consignment',
    },
    {
      'Lot Import Date': '11/08/2026',
      'Group Code': 'VJS',
      'Customer': 'Apex Textiles',
      'Weaver': 'Metro Weaving',
      'Quality': 'Poly Satin 60s',
      'GSM': 140,
      'GLM': 210,
      'Challan Number': 'CH-2026-101',
      'Lot Number': 'LOT-A2',
      'Received Meters': 800,
      'Received KGs': 168,
      'Received Takas': 8,
      'Description': 'Same challan second quality',
    },
  ];

  const instructionRows = [
    {
      'Field Name': 'Lot Import Date',
      'Required?': 'OPTIONAL',
      'Description': 'Lot arrival or import date (DD/MM/YYYY or YYYY-MM-DD). If blank/omitted, automatically defaults to the current date.',
    },
    {
      'Field Name': 'Group Code',
      'Required?': 'OPTIONAL',
      'Description': 'Short customer/group identifier from physical Inward Book (e.g. ARH, VJS, VRST, MSV, KLD, JP, SCP, SBL, KNK, PNK).',
    },
    {
      'Field Name': 'Customer',
      'Required?': 'YES',
      'Description': 'Company name or customer code (e.g. Apex Textiles or CUST-001). Must exist in Customer Master.',
    },
    {
      'Field Name': 'Weaver',
      'Required?': 'OPTIONAL',
      'Description': 'Weaver name or weaver code. Must exist in Weaver Master if provided.',
    },
    {
      'Field Name': 'Quality',
      'Required?': 'YES',
      'Description': 'Fabric quality name or quality code (e.g. Cotton 40s Twill). Must exist in Quality Master.',
    },
    {
      'Field Name': 'GSM',
      'Required?': 'OPTIONAL',
      'Description': 'Grams per Square Meter. Used to disambiguate qualities with identical names. Warns if conflicting with Quality master.',
    },
    {
      'Field Name': 'GLM',
      'Required?': 'OPTIONAL',
      'Description': 'Grams per Linear Meter for this specific fabric lot. Stored directly on the Inward Lot.',
    },
    {
      'Field Name': 'Challan Number',
      'Required?': 'OPTIONAL',
      'Description': 'Delivery challan or invoice reference number from customer/weaver.',
    },
    {
      'Field Name': 'Lot Number',
      'Required?': 'OPTIONAL',
      'Description': 'Lot identification number from the mill or customer.',
    },
    {
      'Field Name': 'Received Meters',
      'Required?': 'YES',
      'Description': 'Total length in meters received. Must be a positive decimal number (e.g. 1200.000).',
    },
    {
      'Field Name': 'Received KGs',
      'Required?': 'OPTIONAL',
      'Description': 'Total weight in kilograms received. Must be a positive decimal number if provided.',
    },
    {
      'Field Name': 'Received Takas',
      'Required?': 'YES',
      'Description': 'Number of physical rolls / takas (integer >= 1). Generates that exact number of individual physical rolls.',
    },
    {
      'Field Name': 'Description',
      'Required?': 'OPTIONAL',
      'Description': 'Free-text notes or remarks regarding this lot.',
    },
  ];

  const workbook = XLSX.utils.book_new();

  const dataSheet = XLSX.utils.json_to_sheet(dataRows);
  dataSheet['!cols'] = [
    { wch: 16 }, // Lot Import Date
    { wch: 14 }, // Group Code
    { wch: 22 }, // Customer
    { wch: 20 }, // Weaver
    { wch: 24 }, // Quality
    { wch: 10 }, // GSM
    { wch: 10 }, // GLM
    { wch: 18 }, // Challan Number
    { wch: 16 }, // Lot Number
    { wch: 16 }, // Received Meters
    { wch: 14 }, // Received KGs
    { wch: 14 }, // Received Takas
    { wch: 28 }, // Description
  ];
  XLSX.utils.book_append_sheet(workbook, dataSheet, 'Inward_Lots');

  const instructionSheet = XLSX.utils.json_to_sheet(instructionRows);
  instructionSheet['!cols'] = [
    { wch: 20 },
    { wch: 12 },
    { wch: 80 },
  ];
  XLSX.utils.book_append_sheet(workbook, instructionSheet, 'Instructions');

  XLSX.writeFile(workbook, 'Inward_Lots_Import_Template.xlsx');
}

export function generateOutwardExcelTemplate(defaultLotNumber?: string) {
  const lotCode = defaultLotNumber?.trim() || 'LOT-A1';
  const dataRows = [
    {
      'Outward Date': '12/08/2026',
      'Lot Number': lotCode,
      'Outward Takas': 6,
      'Outward Meters': 600,
      'Challan Number': 'DC-2026-001',
      'Remarks': 'Partial dispatch to processing',
    },
    {
      'Outward Date': '12/08/2026',
      'Lot Number': defaultLotNumber ? `${lotCode}` : 'LOT-A2',
      'Outward Takas': 8,
      'Outward Meters': 800,
      'Challan Number': 'DC-2026-001',
      'Remarks': 'Full lot outward',
    },
  ];

  const instructionRows = [
    {
      'Field Name': 'Outward Date',
      'Required?': 'OPTIONAL',
      'Description': 'Outward transaction date (DD/MM/YYYY or YYYY-MM-DD). If blank/omitted, automatically defaults to today.',
    },
    {
      'Field Name': 'Lot Number',
      'Required?': 'YES',
      'Description': 'Lot identification number or lot code (e.g. LOT-A1 or LOT-20260811-0001) matching an existing inward lot.',
    },
    {
      'Field Name': 'Outward Takas',
      'Required?': 'YES',
      'Description': 'Number of physical takas/rolls being outwarded (positive integer >= 1). Must not exceed current remaining takas.',
    },
    {
      'Field Name': 'Outward Meters',
      'Required?': 'YES',
      'Description': 'Total length in meters being outwarded (positive decimal). Must not exceed current remaining meters.',
    },
    {
      'Field Name': 'Challan Number',
      'Required?': 'OPTIONAL',
      'Description': 'Delivery challan or dispatch reference number.',
    },
    {
      'Field Name': 'Remarks',
      'Required?': 'OPTIONAL',
      'Description': 'Optional notes or remarks regarding this outward transaction.',
    },
  ];

  const workbook = XLSX.utils.book_new();

  const dataSheet = XLSX.utils.json_to_sheet(dataRows);
  dataSheet['!cols'] = [
    { wch: 16 }, // Outward Date
    { wch: 18 }, // Lot Number
    { wch: 16 }, // Outward Takas
    { wch: 16 }, // Outward Meters
    { wch: 18 }, // Challan Number
    { wch: 30 }, // Remarks
  ];
  XLSX.utils.book_append_sheet(workbook, dataSheet, 'Outward_Transactions');

  const instructionSheet = XLSX.utils.json_to_sheet(instructionRows);
  instructionSheet['!cols'] = [
    { wch: 20 },
    { wch: 12 },
    { wch: 80 },
  ];
  XLSX.utils.book_append_sheet(workbook, instructionSheet, 'Instructions');

  XLSX.writeFile(workbook, 'Outward_Lots_Import_Template.xlsx');
}

