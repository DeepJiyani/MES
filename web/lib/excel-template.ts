import * as XLSX from 'xlsx';

export function generateInwardExcelTemplate() {
  const dataRows = [
    {
      'Customer': 'Apex Textiles',
      'Weaver': 'Metro Weaving',
      'Quality': 'Cotton 40s Twill',
      'GSM': 180,
      'GLM': 270,
      'Color': 'Navy Blue',
      'Challan Number': 'CH-2026-101',
      'Lot Number': 'LOT-A1',
      'Received Meters': 1200,
      'Received KGs': 324,
      'Received Takas': 12,
      'Description': 'First consignment',
    },
    {
      'Customer': 'Apex Textiles',
      'Weaver': 'Metro Weaving',
      'Quality': 'Poly Satin 60s',
      'GSM': 140,
      'GLM': 210,
      'Color': 'Royal Blue',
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
      'Field Name': 'Color',
      'Required?': 'OPTIONAL',
      'Description': 'Color name or color code. Must exist in Color Master if provided. Stored as known color on the Inward Lot.',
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
    { wch: 22 }, // Customer
    { wch: 20 }, // Weaver
    { wch: 24 }, // Quality
    { wch: 10 }, // GSM
    { wch: 10 }, // GLM
    { wch: 16 }, // Color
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
