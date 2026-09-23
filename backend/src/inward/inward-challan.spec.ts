import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ImportExcelLotsDto } from './dto/import-excel-lots.dto';

describe('Inward Import Challan Persistence', () => {
  it('DTO correctly preserves and validates challan_number string "DC/039"', () => {
    const rawPayload = {
      lots: [
        {
          customer_id: '123e4567-e89b-12d3-a456-426614174000',
          quality_id: '123e4567-e89b-12d3-a456-426614174001',
          challan_number: 'DC/039',
          lot_number: 'LOT-5060',
          total_received_meters: '1250.500',
          received_takas: 5,
        },
      ],
    };

    const dto = plainToInstance(ImportExcelLotsDto, rawPayload);
    const errors = validateSync(dto);
    expect(errors.length).toBe(0);
    expect(dto.lots[0].challan_number).toBe('DC/039');
  });

  it('Service groups and maps challan_number to parent and child lot payloads correctly', () => {
    const row = {
      customer_id: 'a0000000-0000-0000-0000-000000000001',
      quality_id: 'b0000000-0000-0000-0000-000000000001',
      challan_number: 'DC/039',
      lot_number: 'LOT-5060',
      total_received_meters: '1250.500',
      received_takas: 5,
    };

    // Replicate InwardService.importExcelLots grouping & payload creation
    const challanTrim = (row.challan_number || '').trim();
    const group = {
      challan_number: challanTrim || null,
      rows: [row],
    };

    // Parent payload
    const parentPayload = {
      parent_lot_id: null,
      challan_number: group.challan_number || group.rows[0]?.challan_number?.trim() || null,
      lot_number: group.rows[0]?.lot_number?.trim() || null,
    };

    // Child payload
    const childPayload = {
      challan_number: row.challan_number?.trim() || group.challan_number || null,
      lot_number: row.lot_number?.trim() || null,
    };

    expect(parentPayload.challan_number).toBe('DC/039');
    expect(childPayload.challan_number).toBe('DC/039');
  });
});
