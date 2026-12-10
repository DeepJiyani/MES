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
      'Description': 'Number of physical takas (integer >= 1). Generates that exact number of individual physical takas.',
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

/**
 * Header + sample rows of the outward import template. Must match the fixed physical columns A–T read by
 * parseOutwardExcelReport (lib/outward-excel-parser.ts); the previous 6-column layout
 * (Outward Date, Lot Number, Outward Takas, ...) could not be imported.
 */
export function outwardTemplateMatrix(defaultLotNumber?: string): (string | number)[][] {
  const lotCode = defaultLotNumber?.trim() || 'LOT-A1';
  const header = [
    'Date', 'Lot No.', 'Bill No.', 'Item Name', 'fPcs', 'gMts', 'fMts', 'sMts', // A–H: SALES (outward)
    'Inward Date', 'Party Name', 'Inward Item Name', 'gPcs', '', 'Inward gMts', // I–N: INWARD (reference); M ignored
    '', '', '', '', '', // O–S: ignored
    'Bal gMts', // T: BALANCE
  ];
  const sampleRows = [
    ['12/08/2026', lotCode, 'DC-2026-001', 'Cotton 40s Twill', 6, 600, 590, 585, '01/08/2026', 'Apex Textiles Pvt Ltd', 'Cotton 40s Twill', 14, '', 1400, '', '', '', '', '', 800],
    ['12/08/2026', defaultLotNumber ? lotCode : 'LOT-A2', 'DC-2026-002', 'Cotton 40s Twill', 8, 800, 790, 785, '01/08/2026', 'Apex Textiles Pvt Ltd', 'Cotton 40s Twill', 8, '', 800, '', '', '', '', '', 0],
  ];
  return [header, ...sampleRows];
}

export function generateOutwardExcelTemplate(defaultLotNumber?: string) {
  const [header, ...sampleRows] = outwardTemplateMatrix(defaultLotNumber);

  const instructionRows = [
    { 'Column': 'A  Date', 'Required?': 'OPTIONAL', 'Description': 'Outward (sales) date, DD/MM/YYYY or YYYY-MM-DD. Defaults to today when blank.' },
    { 'Column': 'B  Lot No.', 'Required?': 'YES', 'Description': 'Lot number or lot code of an existing inward lot (e.g. LOT-20260811-0001).' },
    { 'Column': 'C  Bill No.', 'Required?': 'OPTIONAL', 'Description': 'Bill / delivery challan number.' },
    { 'Column': 'D  Item Name', 'Required?': 'OPTIONAL', 'Description': 'Quality name as billed; compared with the lot quality.' },
    { 'Column': 'E  fPcs', 'Required?': 'YES', 'Description': 'Finished pieces (takas) outwarded, whole number >= 0.' },
    { 'Column': 'F  gMts', 'Required?': 'YES', 'Description': 'Outwarded grey meters (positive number). This is the outward quantity.' },
    { 'Column': 'G  fMts / H  sMts', 'Required?': 'OPTIONAL', 'Description': 'Finished and sorted meters.' },
    { 'Column': 'I  Inward Date', 'Required?': 'OPTIONAL', 'Description': 'Inward date of the lot (reference).' },
    { 'Column': 'J  Party Name', 'Required?': 'YES', 'Description': 'Customer (party) name; used to match the lot.' },
    { 'Column': 'K  Inward Item Name', 'Required?': 'OPTIONAL', 'Description': 'Quality name on the inward side (reference / matching).' },
    { 'Column': 'L  gPcs / N  Inward gMts', 'Required?': 'OPTIONAL', 'Description': 'Received pieces and meters (reference).' },
    { 'Column': 'M, O–S', 'Required?': '-', 'Description': 'Ignored.' },
    { 'Column': 'T  Bal gMts', 'Required?': 'OPTIONAL', 'Description': 'Balance grey meters after this outward; 0 marks the lot fully outwarded.' },
  ];

  const workbook = XLSX.utils.book_new();

  const dataSheet = XLSX.utils.aoa_to_sheet([header, ...sampleRows]);
  dataSheet['!cols'] = header.map((h) => ({ wch: h ? Math.max(10, String(h).length + 4) : 4 }));
  dataSheet['!cols'][1] = { wch: 22 }; // Lot No.
  dataSheet['!cols'][9] = { wch: 26 }; // Party Name
  XLSX.utils.book_append_sheet(workbook, dataSheet, 'Outward_Transactions');

  const instructionSheet = XLSX.utils.json_to_sheet(instructionRows);
  instructionSheet['!cols'] = [
    { wch: 24 },
    { wch: 12 },
    { wch: 80 },
  ];
  XLSX.utils.book_append_sheet(workbook, instructionSheet, 'Instructions');

  XLSX.writeFile(workbook, 'Outward_Lots_Import_Template.xlsx');
}

// ==========================================
// MASTER DATA IMPORT TEMPLATES
// ==========================================

export function generateCustomerExcelTemplate() {
  const dataRows = [
    {
      'Company Name': 'Apex Textiles Pvt Ltd',
      'Customer Code': 'CUST-000101',
      'Billing Address': 'Plot 42, GIDC Sachin, Surat',
      'Tax Identifier': '24AAACA1234A1Z5',
      'Phone': '+91 9876543210',
      'Email': 'contact@apextextiles.com',
      'Status': 'Active',
    },
    {
      'Company Name': 'Metro Fabrics Corp',
      'Customer Code': '',
      'Billing Address': 'Ring Road Market, Surat',
      'Tax Identifier': '',
      'Phone': '+91 9123456789',
      'Email': 'orders@metrofab.com',
      'Status': 'Active',
    },
  ];

  const instructionRows = [
    {
      'Field Name': 'Company Name',
      'Required?': 'YES',
      'Description': 'Full registered company or business name of the customer. Must not be blank.',
    },
    {
      'Field Name': 'Customer Code',
      'Required?': 'OPTIONAL',
      'Description': 'Unique identifier (e.g. CUST-000101). If omitted or left blank, the system automatically assigns the next sequential code (CUST-XXXXXX).',
    },
    {
      'Field Name': 'Billing Address',
      'Required?': 'OPTIONAL',
      'Description': 'Primary billing or registered commercial address.',
    },
    {
      'Field Name': 'Tax Identifier',
      'Required?': 'OPTIONAL',
      'Description': 'GSTIN or Tax identification number. If provided, must be unique across all customers.',
    },
    {
      'Field Name': 'Phone',
      'Required?': 'OPTIONAL',
      'Description': 'Primary contact telephone or mobile number.',
    },
    {
      'Field Name': 'Email',
      'Required?': 'OPTIONAL',
      'Description': 'Primary commercial or billing email address.',
    },
    {
      'Field Name': 'Status',
      'Required?': 'OPTIONAL',
      'Description': '"Active" or "Deactivated". Defaults to "Active" if omitted.',
    },
  ];

  const workbook = XLSX.utils.book_new();

  const dataSheet = XLSX.utils.json_to_sheet(dataRows);
  dataSheet['!cols'] = [
    { wch: 28 }, // Company Name
    { wch: 16 }, // Customer Code
    { wch: 32 }, // Billing Address
    { wch: 20 }, // Tax Identifier
    { wch: 18 }, // Phone
    { wch: 28 }, // Email
    { wch: 12 }, // Status
  ];
  XLSX.utils.book_append_sheet(workbook, dataSheet, 'Customers');

  const instructionSheet = XLSX.utils.json_to_sheet(instructionRows);
  instructionSheet['!cols'] = [
    { wch: 20 },
    { wch: 14 },
    { wch: 80 },
  ];
  XLSX.utils.book_append_sheet(workbook, instructionSheet, 'Instructions');

  XLSX.writeFile(workbook, 'Customer_Master_Import_Template.xlsx');
}

export function generateWeaverExcelTemplate() {
  const dataRows = [
    {
      'Weaver Name': 'Metro Weaving Mills',
      'Weaver Code': 'WVR-000101',
      'Loom Type': 'AIRJET',
      'City Cluster': 'Surat',
      'Quality Rating': 'A+',
      'Specialties': 'Cotton Voile, Rayon',
      'Notes': 'Morning batch deliveries preferred',
      'Status': 'Active',
    },
    {
      'Weaver Name': 'Global Textile Weavers',
      'Weaver Code': '',
      'Loom Type': 'RAPPIER',
      'City Cluster': 'Bhiwandi',
      'Quality Rating': 'A',
      'Specialties': 'Jacquard',
      'Notes': '',
      'Status': 'Active',
    },
  ];

  const instructionRows = [
    {
      'Field Name': 'Weaver Name',
      'Required?': 'YES',
      'Description': 'Full commercial name of the weaving mill or unit. Must not be blank.',
    },
    {
      'Field Name': 'Weaver Code',
      'Required?': 'OPTIONAL',
      'Description': 'Unique identifier (e.g. WVR-000101). If omitted or left blank, the system automatically assigns the next sequential code (WVR-XXXXXX).',
    },
    {
      'Field Name': 'Loom Type',
      'Required?': 'OPTIONAL',
      'Description': 'Loom machinery category (e.g. AIRJET, RAPPIER, WATERJET, PROJECTILE, SHUTTLE, AUTO_LOOM).',
    },
    {
      'Field Name': 'City Cluster',
      'Required?': 'OPTIONAL',
      'Description': 'Manufacturing cluster or location (e.g. Surat, Bhiwandi, Ichalkaranji, Ahmedabad).',
    },
    {
      'Field Name': 'Quality Rating',
      'Required?': 'OPTIONAL',
      'Description': 'Quality rating grade (e.g. A+, A, B+, B, C).',
    },
    {
      'Field Name': 'Specialties',
      'Required?': 'OPTIONAL',
      'Description': 'Fabric types or construction specialties typically produced by this weaver.',
    },
    {
      'Field Name': 'Notes',
      'Required?': 'OPTIONAL',
      'Description': 'Operational notes or special handling instructions.',
    },
    {
      'Field Name': 'Status',
      'Required?': 'OPTIONAL',
      'Description': '"Active" or "Deactivated". Defaults to "Active" if omitted.',
    },
  ];

  const workbook = XLSX.utils.book_new();

  const dataSheet = XLSX.utils.json_to_sheet(dataRows);
  dataSheet['!cols'] = [
    { wch: 28 }, // Weaver Name
    { wch: 16 }, // Weaver Code
    { wch: 16 }, // Loom Type
    { wch: 16 }, // City Cluster
    { wch: 16 }, // Quality Rating
    { wch: 26 }, // Specialties
    { wch: 32 }, // Notes
    { wch: 12 }, // Status
  ];
  XLSX.utils.book_append_sheet(workbook, dataSheet, 'Weavers');

  const instructionSheet = XLSX.utils.json_to_sheet(instructionRows);
  instructionSheet['!cols'] = [
    { wch: 20 },
    { wch: 14 },
    { wch: 80 },
  ];
  XLSX.utils.book_append_sheet(workbook, instructionSheet, 'Instructions');

  XLSX.writeFile(workbook, 'Weaver_Master_Import_Template.xlsx');
}

export function generateQualityExcelTemplate() {
  const dataRows = [
    {
      'Quality Name': 'Cotton 40s Twill',
      'Quality Code': 'QLT-000101',
      'Fabric Type': 'Cotton',
      'Construction': '92x88 / 40x40',
      'Width': 58,
      'Weight GSM': 180,
      'Customer Scope': 'GLOBAL',
      'Assigned Customers': '',
      'Description': 'Twill weave combed cotton suitable for reactive dyeing',
      'Status': 'Active',
    },
    {
      'Quality Name': 'Apex Satin 60s',
      'Quality Code': '',
      'Fabric Type': 'Polyester',
      'Construction': '120x80 / 60x60',
      'Width': 60,
      'Weight GSM': 140,
      'Customer Scope': 'CUSTOMER_SPECIFIC',
      'Assigned Customers': 'Apex Textiles Pvt Ltd',
      'Description': 'Customer-specific satin finish',
      'Status': 'Active',
    },
  ];

  const instructionRows = [
    {
      'Field Name': 'Quality Name',
      'Required?': 'YES',
      'Description': 'Descriptive quality or fabric grade name (e.g. Cotton 40s Twill). Must not be blank.',
    },
    {
      'Field Name': 'Quality Code',
      'Required?': 'OPTIONAL',
      'Description': 'Unique identifier (e.g. QLT-000101). If omitted or left blank, the system automatically assigns the next sequential code (QLT-XXXXXX).',
    },
    {
      'Field Name': 'Fabric Type',
      'Required?': 'OPTIONAL',
      'Description': 'Fiber composition (e.g. Cotton, Polyester, Viscose, Nylon, Silk, Blend, Acrylic).',
    },
    {
      'Field Name': 'Construction',
      'Required?': 'OPTIONAL',
      'Description': 'Weave construction specification (e.g. 92x88 / 40x40).',
    },
    {
      'Field Name': 'Width',
      'Required?': 'OPTIONAL',
      'Description': 'Finished fabric width in inches (numeric decimal, e.g. 58.00).',
    },
    {
      'Field Name': 'Weight GSM',
      'Required?': 'OPTIONAL',
      'Description': 'Weight in Grams per Square Meter (numeric decimal, e.g. 180.00).',
    },
    {
      'Field Name': 'Customer Scope',
      'Required?': 'OPTIONAL',
      'Description': '"GLOBAL" (available to all customers) or "CUSTOMER_SPECIFIC" (restricted). Defaults to "GLOBAL".',
    },
    {
      'Field Name': 'Assigned Customers',
      'Required?': 'OPTIONAL',
      'Description': 'Comma-separated customer company names or customer codes. Required ONLY when Customer Scope is "CUSTOMER_SPECIFIC". Must match existing customers in Customer Master.',
    },
    {
      'Field Name': 'Description',
      'Required?': 'OPTIONAL',
      'Description': 'Technical specifications, handling notes, or processing remarks.',
    },
    {
      'Field Name': 'Status',
      'Required?': 'OPTIONAL',
      'Description': '"Active" or "Deactivated". Defaults to "Active" if omitted.',
    },
  ];

  const workbook = XLSX.utils.book_new();

  const dataSheet = XLSX.utils.json_to_sheet(dataRows);
  dataSheet['!cols'] = [
    { wch: 26 }, // Quality Name
    { wch: 16 }, // Quality Code
    { wch: 16 }, // Fabric Type
    { wch: 18 }, // Construction
    { wch: 10 }, // Width
    { wch: 14 }, // Weight GSM
    { wch: 18 }, // Customer Scope
    { wch: 28 }, // Assigned Customers
    { wch: 34 }, // Description
    { wch: 12 }, // Status
  ];
  XLSX.utils.book_append_sheet(workbook, dataSheet, 'Qualities');

  const instructionSheet = XLSX.utils.json_to_sheet(instructionRows);
  instructionSheet['!cols'] = [
    { wch: 20 },
    { wch: 14 },
    { wch: 80 },
  ];
  XLSX.utils.book_append_sheet(workbook, instructionSheet, 'Instructions');

  XLSX.writeFile(workbook, 'Quality_Master_Import_Template.xlsx');
}

export function generateColorExcelTemplate() {
  const dataRows = [
    {
      'Color Name': 'Navy Blue #42',
      'Color Code': 'CLR-000101',
      'Color Group': 'Disperse',
      'Unit': 'KG',
      'Description': 'Standard deep navy shade for polyester twill',
      'Status': 'Active',
    },
    {
      'Color Name': 'Emerald Green',
      'Color Code': '',
      'Color Group': 'Reactive',
      'Unit': 'KG',
      'Description': 'Bright green reactive shade',
      'Status': 'Active',
    },
  ];

  const instructionRows = [
    {
      'Field Name': 'Color Name',
      'Required?': 'YES',
      'Description': 'Shade or color designation (e.g. Navy Blue #42). Must not be blank.',
    },
    {
      'Field Name': 'Color Code',
      'Required?': 'OPTIONAL',
      'Description': 'Unique color identifier (e.g. CLR-000101). If omitted or left blank, the system automatically assigns the next sequential code (CLR-XXXXXX).',
    },
    {
      'Field Name': 'Color Group',
      'Required?': 'OPTIONAL',
      'Description': 'Shade group or dye class (e.g. Disperse, Nylon, Viscose, Acrylic, Reactive, Vat).',
    },
    {
      'Field Name': 'Unit',
      'Required?': 'OPTIONAL',
      'Description': 'Inventory unit of measure (e.g. KG, defaults to KG).',
    },
    {
      'Field Name': 'Description',
      'Required?': 'OPTIONAL',
      'Description': 'Optional shade description or formula notes.',
    },
    {
      'Field Name': 'Status',
      'Required?': 'OPTIONAL',
      'Description': '"Active" or "Deactivated". Defaults to "Active" if omitted.',
    },
  ];

  const workbook = XLSX.utils.book_new();

  const dataSheet = XLSX.utils.json_to_sheet(dataRows);
  dataSheet['!cols'] = [
    { wch: 24 }, // Color Name
    { wch: 16 }, // Color Code
    { wch: 16 }, // Color Group
    { wch: 10 }, // Unit
    { wch: 34 }, // Description
    { wch: 12 }, // Status
  ];
  XLSX.utils.book_append_sheet(workbook, dataSheet, 'Colors');

  const instructionSheet = XLSX.utils.json_to_sheet(instructionRows);
  instructionSheet['!cols'] = [
    { wch: 20 },
    { wch: 14 },
    { wch: 80 },
  ];
  XLSX.utils.book_append_sheet(workbook, instructionSheet, 'Instructions');

  XLSX.writeFile(workbook, 'Color_Master_Import_Template.xlsx');
}

export function generateChemicalExcelTemplate() {
  const dataRows = [
    {
      'Chemical Name': 'Acetic Acid 98%',
      'Chemical Code': 'CHM-000101',
      'Chemical Group': 'Acids',
      'Unit': 'KG',
      'Color Code': '#3B82F6',
      'Color Tag': 'Blue',
      'Visual Icon': 'flask',
      'Status': 'Active',
    },
    {
      'Chemical Name': 'Sodium Hydrosulphite',
      'Chemical Code': '',
      'Chemical Group': 'Dyeing, Auxiliaries',
      'Unit': 'KG',
      'Color Code': '',
      'Color Tag': '',
      'Visual Icon': '',
      'Status': 'Active',
    },
  ];

  const instructionRows = [
    {
      'Field Name': 'Chemical Name',
      'Required?': 'YES',
      'Description': 'Chemical or dyestuff name (e.g. Acetic Acid 98%). Must not be blank.',
    },
    {
      'Field Name': 'Chemical Code',
      'Required?': 'OPTIONAL',
      'Description': 'Unique chemical code (e.g. CHM-000101). If omitted or left blank, the system automatically assigns the next sequential code (CHM-XXXXXX).',
    },
    {
      'Field Name': 'Chemical Group',
      'Required?': 'OPTIONAL',
      'Description': 'Category or functional group (e.g. Dyeing, Finishing, Weight Reduction, Scouring, Acids, Bleaching). Multiple groups can be comma-separated.',
    },
    {
      'Field Name': 'Unit',
      'Required?': 'OPTIONAL',
      'Description': 'Unit of measure (e.g. KG, g/L, ml/Kg, %, L, mL). Defaults to "KG".',
    },
    {
      'Field Name': 'Color Code',
      'Required?': 'OPTIONAL',
      'Description': '6-character hexadecimal color tag code (e.g. #3B82F6 or #FF0000).',
    },
    {
      'Field Name': 'Color Tag',
      'Required?': 'OPTIONAL',
      'Description': 'Descriptive visual color tag name (e.g. Blue, Green, Red).',
    },
    {
      'Field Name': 'Visual Icon',
      'Required?': 'OPTIONAL',
      'Description': 'Visual indicator icon name (e.g. flask, droplet, beaker).',
    },
    {
      'Field Name': 'Status',
      'Required?': 'OPTIONAL',
      'Description': '"Active" or "Deactivated". Defaults to "Active" if omitted.',
    },
  ];

  const workbook = XLSX.utils.book_new();

  const dataSheet = XLSX.utils.json_to_sheet(dataRows);
  dataSheet['!cols'] = [
    { wch: 28 }, // Chemical Name
    { wch: 16 }, // Chemical Code
    { wch: 24 }, // Chemical Group
    { wch: 10 }, // Unit
    { wch: 14 }, // Color Code
    { wch: 14 }, // Color Tag
    { wch: 14 }, // Visual Icon
    { wch: 12 }, // Status
  ];
  XLSX.utils.book_append_sheet(workbook, dataSheet, 'Chemicals');

  const instructionSheet = XLSX.utils.json_to_sheet(instructionRows);
  instructionSheet['!cols'] = [
    { wch: 20 },
    { wch: 14 },
    { wch: 80 },
  ];
  XLSX.utils.book_append_sheet(workbook, instructionSheet, 'Instructions');

  XLSX.writeFile(workbook, 'Chemical_Master_Import_Template.xlsx');
}


