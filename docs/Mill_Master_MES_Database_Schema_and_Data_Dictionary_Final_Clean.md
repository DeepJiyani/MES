### **execution_pieces** 

|Field|Type|Constraint /<br>Relation|Purpose|
|---|---|---|---|
|id|UUID|PK|Execution-piece link ID|
|execution_id|UUID|FK →<br>process_execution<br>s.id|Machine execution|
|piece_id|UUID|FK →<br>inward_pieces.id|Exact physical piece/roll|
|input_length_<br>m|NUMERIC(14,<br>3)|NULL|Length entering execution|
|output_length_<br>m|NUMERIC(14,<br>3)|NULL|Length leaving execution|
|input_weight_k<br>g|NUMERIC(12,<br>3)|NULL|Weight entering execution|
|output_weight_<br>kg|NUMERIC(12,<br>3)|NULL|Weight leaving execution|
|status|VARCHAR(32<br>)|NOT NULL|PROCESSED/DAMAGED/REJECTED/<br>SPLIT|
|scanned_at|TIMESTAMP<br>TZ|NULL|Barcode scan time|
|created_at|TIMESTAMP<br>TZ|NOT NULL|Link creation time|



## **Current Integrity & Concurrency Requirements** 

- Machine allocation, start, completion and release are lifecycle states of process_executions. 

- A process step has at most one active process_executions record unless parallel execution is explicitly enabled by a future business rule. 

- Machine availability and execution state are checked transactionally before allocation/start; PostgreSQL row-level locking is authoritative for critical concurrent state changes. 

- programs.version and machines.version support stale-client detection. 

- Chemical stock movement and production consumption are represented by chemical_transactions; CONSUMPTION transactions reference the relevant execution and/or program step. 

- Approved rework creates corrective program_steps with PENDING_ALLOTMENT so the normal Kanban flow handles the rework. 

- recipe_steps contains exactly one of recipe_id or lab_trial_id; recipe_chemicals references recipe_steps for both trials and approved recipes. 

- Piece lineage is preserved through inward_pieces.parent_piece_id and execution_pieces. 

- Critical Flutter mutations use a local SQLite outbox with client-generated idempotency UUIDs. The outbox is client-side reliability state and is not part of the PostgreSQL business schema. 

- Current PostgreSQL schema: 33 tables. 

# Mill Master MES 

## **Database Schema & Data Dictionary** 

Development baseline — PostgreSQL database schema and data dictionary for the Mill Master MES. This document defines the database structure, fields, relationships, integrity rules and security requirements to be implemented. It is the database source of truth for development. 

## **1. Core Database Rules** 

- PostgreSQL is the source of truth. 

- Use UUID internal primary keys and separate unique business codes where required. 

- Use TIMESTAMPTZ for timestamps. 

- Use NUMERIC for quantities, rates, salaries and financial amounts. 

- Prefer status/inactivation over hard deletion of business history. 

- Completed production, recipe approval and financial history must be preserved. 

- Passwords are stored only as secure password hashes. 

## **2. Tables & Fields** 

### **users** 

|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|User ID|
|employee_id|UUID|FK employees.id,UNIQUE|Linkedperson|
|username|VARCHAR(64)|UNIQUE NOT NULL|Login name|
|email|VARCHAR(255)|UNIQUE|Email|
|phone|VARCHAR(32)|UNIQUE|Phone|
|password_hash|TEXT|NOT NULL|Password hash only|
|is_active|BOOLEAN|DEFAULT TRUE|Account status|
|last_login_at|TIMESTAMPTZ|NULL|Last login|
|created_at|TIMESTAMPTZ|NOT NULL|Created|
|updated_at|TIMESTAMPTZ|NOT NULL|Updated|



### **roles** 

|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|Role ID|
|code|VARCHAR(64)|UNIQUE NOT NULL|Role code|
|name|VARCHAR(128)|NOT NULL|Role name|
|description|TEXT|NULL|Description|
|is_active|BOOLEAN|DEFAULT TRUE|Active|
|created_at|TIMESTAMPTZ|NOT NULL|Created|
|**permissions**<br>**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|id|UUID|PK|Permission ID|
|code|VARCHAR(128)|UNIQUE NOT NULL|Permission code|



|module|VARCHAR(64)|NOT NULL|Module|
|---|---|---|---|
|action|VARCHAR(64)|NOT NULL|Action|
|description|TEXT|NULL|Description|



### **role_permissions** 

|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|---|---|---|---|
|role_id|UUID|PK/FK roles.id|Role|
|permission_id|UUID|PK/FKpermissions.id|Permission|



### **audit_logs** 

|**Field**|**Type**|**Constraint/ Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|Audit ID|
|user_id|UUID|FK users.id|Actor|
|action|VARCHAR(128)|NOT NULL|Action|
|entity_type|VARCHAR(128)|NOT NULL|Entity|
|entity_id|UUID|NULL|EntityID|
|old_data|JSONB|NULL|Before state|
|new_data|JSONB|NULL|After state|
|ip_address|INET|NULL|Source IP|
|device_info|TEXT|NULL|Device|
|result|VARCHAR(32)|NOT NULL|SUCCESS/FAILED|
|created_at|TIMESTAMPTZ|NOT NULL|Time|



### **customers** 

|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|Customer ID|
|customer_code|VARCHAR(32)|UNIQUE NOT NULL|Customer code|
|company_name|VARCHAR(128)|NOT NULL|Company|
|billing_address|TEXT|NOT NULL|Billingaddress|
|tax_identifier|VARCHAR(64)|UNIQUE|GST/tax ID|
|phone|VARCHAR(32)|NULL|Phone|
|email|VARCHAR(255)|NULL|Email|
|is_active|BOOLEAN|DEFAULT TRUE|Active|
|created_at|TIMESTAMPTZ|NOT NULL|Created|
|updated_at|TIMESTAMPTZ|NOT NULL|Updated|



### **weavers** 

|**Field**|**Type**|**Constraint/ Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|Weaver ID|
|weaver_code|VARCHAR(32)|UNIQUE NOT NULL|Weaver code|
|weaver_name|VARCHAR(128)|NOT NULL|Weaver name|
|loom_type|VARCHAR(64)|NOT NULL|Loom type|
|city_cluster|VARCHAR(64)|NOT NULL|Cluster|
|specialties|TEXT|NULL|Specialties|
|quality_rating|NUMERIC(4,2)|NULL|Rating|
|notes|TEXT|NULL|Notes|
|is_active|BOOLEAN|DEFAULT TRUE|Active|
|created_at|TIMESTAMPTZ|NOT NULL|Created|
|updated_at|TIMESTAMPTZ|NOT NULL|Updated|



### **qualities** 

|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|QualityID|
|quality_code|VARCHAR(32)|UNIQUE NOT NULL|Qualitycode|
|quality_name|VARCHAR(128)|NOT NULL|Qualityname|
|fiber_type|VARCHAR(64)|NULL|Fiber|
|construction|VARCHAR(128)|NULL|Construction|
|width|NUMERIC(10,2)|NULL|Width|
|weight_gsm|NUMERIC(10,2)|NULL|GSM|
|description|TEXT|NULL|Description|
|is_active|BOOLEAN|DEFAULT TRUE|Active|



### **colors** 

|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|Color ID|
|color_code|VARCHAR(64)|UNIQUE NOT NULL|Color code|
|color_name|VARCHAR(128)|NOT NULL|Color name|
|description|TEXT|NULL|Description|
|is_active|BOOLEAN|DEFAULT TRUE|Active|



### **machines** 

|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|Machine ID|
|workstation_id|VARCHAR(32)|UNIQUE NOT NULL|Machine code|
|machine_name|VARCHAR(64)|NOT NULL|Machine name|
|machine_class|VARCHAR(64)|NOT NULL|Class|
|min_capacity_kg|NUMERIC(10,2)|NOT NULL|Min capacity|
|max_capacity_kg|NUMERIC(10,2)|NOT NULL|Max capacity|
|kanban_column_order|INTEGER|NOT NULL|Kanban order|
|is_operational|BOOLEAN|DEFAULT TRUE|Operational|
|status|VARCHAR(32)|NOT NULL|Machine status|
|created_at|TIMESTAMPTZ|NOT NULL|Created|
|updated_at|TIMESTAMPTZ|NOT NULL|Updated|
|version|INTEGER|NOT NULL<br>DEFAULT 1|Optimistic<br>concurrency version|



### **processes** 

|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|Process ID|
|process_code|VARCHAR(32)|UNIQUE NOT NULL|Process code|
|process_name|VARCHAR(128)|NOT NULL|Process name|
|required_machine_class|VARCHAR(64)|NOT NULL|Machine class|
|primary_objective|TEXT|NULL|Objective|
|visual_icon|VARCHAR(128)|NULL|Operator icon|
|is_active|BOOLEAN|DEFAULT TRUE|Active|



### **inward_lots** 

|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|Internal ID|
|lot_id|VARCHAR(32)|UNIQUE NOT NULL|Business lot|
|inward_type|VARCHAR(32)|NOT NULL|MATERIAL_TRANSFER/SAMPLE|
|voucher_number|VARCHAR(64)|NULL|Voucher|
|sample_id|VARCHAR(64)|NULL|Sample|
|customer_id|UUID|FK customers.id|Customer|
|weaver_id|UUID|FK weavers.id|Weaver|
|quality_id|UUID|FKqualities.id|Quality|
|total_received_meters|NUMERIC(14,3)|NOT NULL|Received meters|
|remaining_unassigned_meters|NUMERIC(14,3)|NOT NULL|Unassigned meters|
|status|VARCHAR(32)|NOT NULL|Lot status|
|created_by|UUID|FK users.id|Creator|
|created_at|TIMESTAMPTZ|NOT NULL|Created|
|updated_at|TIMESTAMPTZ|NOT NULL|Updated|



### **inward_pieces** 

|**Field**|**Type**|**Constraint /**<br>**Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|Piece ID|
|lot_id|UUID|FK inward_lots.id|Lot|
|piece_number|VARCHAR(64)|NOT NULL|Piece/roll number|
|gross_weight_kg|NUMERIC(12,3)|NOT NULL|Gross|
|tare_weight_kg|NUMERIC(12,3)|NOT NULL|Tare|
|net_weight_kg|NUMERIC(12,3)|NOT NULL|Net|
|measured_length_m|NUMERIC(14,3)|NOT NULL|Length|
|barcode|VARCHAR(128)|UNIQUE|Barcode|
|status|VARCHAR(32)|NOT NULL|Piece status|



|created_at|TIMESTAMPTZ|NOT NULL|Created|
|---|---|---|---|
|parent_piece_<br>id|UUID|FK →<br>inward_pieces.<br>id, NULL|Parent physical piece when a roll is split|
|lineage_statu<br>s|VARCHAR(3<br>2)|NOT NULL<br>DEFAULT<br>'ACTIVE'|ACTIVE/SPLIT/DAMAGED/REJECTED/CL<br>OSED|



### **shade_splits** 

|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|Shade split|
|lot_id|UUID|FK inward_lots.id|Lot|
|color_id|UUID|FK colors.id|Color|
|shade_code|VARCHAR(64)|NOT NULL|Shade|
|allocated_meters|NUMERIC(14,3)|NOT NULL|Allocated|
|remaining_meters|NUMERIC(14,3)|NOT NULL|Remaining|
|status|VARCHAR(32)|NOT NULL|Status|
|created_at|TIMESTAMPTZ|NOT NULL|Created|
|updated_at|TIMESTAMPTZ|NOT NULL|Updated|



### **inventory_movements** 

|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|Movement ID|
|lot_id|UUID|FK inward_lots.id|Lot|
|piece_id|UUID|FK inward_pieces.id|Piece|
|program_id|UUID|FKprograms.id|Program|
|movement_type|VARCHAR(32)|NOT NULL|Movement type|
|quantity_meters|NUMERIC(14,3)|NULL|Meters|
|quantity_kg|NUMERIC(14,3)|NULL|Kg|
|reference_type|VARCHAR(64)|NULL|Reference type|
|reference_id|UUID|NULL|Reference|
|created_by|UUID|FK users.id|Actor|
|created_at|TIMESTAMPTZ|NOT NULL|Time|



### **lab_trials** 

|**Field**|**Type**|**Constraint/ Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|Trial ID|
|lab_process_id|VARCHAR(32)|UNIQUE NOT NULL|Trial code|
|customer_id|UUID|FK customers.id|Customer|
|weaver_id|UUID|FK weavers.id|Weaver|
|quality_id|UUID|FKqualities.id|Quality|
|color_id|UUID|FK colors.id|Color|
|target_color|VARCHAR(64)|NOT NULL|Target shade|
|color_density_percent|NUMERIC(5,2)|NOT NULL|Density|
|lab_assistant_id|UUID|FK users.id|Lab assistant|
|status|VARCHAR(32)|NOT NULL|PENDING/APPROVED/REJECTED|
|approved_by|UUID|FK users.id|Approver|
|approved_at|TIMESTAMPTZ|NULL|Approval time|
|created_at|TIMESTAMPTZ|NOT NULL|Created|
|updated_at|TIMESTAMPTZ|NOT NULL|Updated|



### **recipes** 

|**Field**|**Type**|**Constraint/ Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|Recipe ID|
|recipe_id|VARCHAR(32)|UNIQUE NOT NULL|Recipe code|
|customer_id|UUID|FK customers.id|Customer|
|weaver_id|UUID|FK weavers.id|Weaver|
|quality_id|UUID|FKqualities.id|Quality|
|color_id|UUID|FK colors.id|Color|
|revision_no|INTEGER|NOT NULL|Current revision|
|status|VARCHAR(32)|NOT NULL|DRAFT/APPROVED/ARCHIVED|
|approved_by|UUID|FK users.id|Approver|



|approved_at|TIMESTAMPTZ|NULL|Approval|
|---|---|---|---|
|created_at|TIMESTAMPTZ|NOT NULL|Created|
|updated_at|TIMESTAMPTZ|NOT NULL|Updated|



### **recipe_steps** 

|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|StepID|
|recipe_id|UUID|FK → recipes.id,<br>NULL|Permanent recipe<br>owner; exactly one<br>of<br>recipe_id/lab_trial_id|
|revision_no|INTEGER|NOT NULL|Revision|
|sequence_no|INTEGER|NOT NULL|Order|
|process_id|UUID|FKprocesses.id|Process|
|temperature_target|NUMERIC(8,2)|NULL|Temperature|
|ramp_rate|NUMERIC(8,3)|NULL|Ramp|
|dwell_time|NUMERIC(10,2)|NULL|Dwell|
|lab_trial_id|UUID|FK → lab_trials.id,<br>NULL|Lab trial owner;<br>exactly one of<br>recipe_id/lab_trial_id|



### **recipe_chemicals** 

|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|Recipe chemical|
|recipe_step_id|UUID|FK recipe_steps.id|Step|
|chemical_id|UUID|FK chemicals.id|Chemical|
|dosage|NUMERIC(12,3)|NOT NULL|Dosage|
|unit|VARCHAR(32)|NOT NULL|Unit|



### **programs** 

|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|Program ID|
|program_id|VARCHAR(32)|UNIQUE NOT NULL|Program code|
|lot_id|UUID|FK inward_lots.id|Lot|
|shade_split_id|UUID|FK shade_splits.id|Shade split|
|recipe_id|UUID|FK recipes.id|Recipe|
|assigned_shade_meters|NUMERIC(14,3)|NOT NULL|Quantity|
|expected_completion_date|DATE|NOT NULL|Expected date|
|status|VARCHAR(32)|NOT NULL|Program status|
|priority|INTEGER|DEFAULT 0|Priority|
|created_by|UUID|FK users.id|Creator|
|created_at|TIMESTAMPTZ|NOT NULL|Created|
|updated_at|TIMESTAMPTZ|NOT NULL|Updated|
|version<br>**program_steps**<br>|INTEGER<br>|NOT NULL<br>DEFAULT 1<br>|Optimistic<br>concurrency version<br>|
|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|id|UUID|PK|StepID|
|program_id|UUID|FKprograms.id|Program|
|sequence_no|INTEGER|NOT NULL|Route order|
|process_id|UUID|FKprocesses.id|Process|
|recipe_revision_no|INTEGER|NOT NULL|Recipe revision|
|status|VARCHAR(32)|NOT NULL|Stepstatus|
|required_machine_class|VARCHAR(64)|NOT NULL|Machine class|
|started_at|TIMESTAMPTZ|NULL|Start|
|completed_at|TIMESTAMPTZ|NULL|Complete|



### **process_executions** 

**Field Type Constraint / Relation Purpose** 

|id|UUID|PK|Execution ID|
|---|---|---|---|
|program_step_id|UUID|FKprogram_steps.id|Step|
|machine_id|UUID|FK machines.id|Machine|
|operator_id|UUID|FK users.id|Operator|
|started_at|TIMESTAMPTZ|NULL|Start|
|completed_at|TIMESTAMPTZ|NULL|Complete|
|actual_temperature|NUMERIC(8,2)|NULL|Temperature|
|actual_speed|NUMERIC(10,3)|NULL|Speed|
|input_meters|NUMERIC(14,3)|NULL|Input|
|output_meters|NUMERIC(14,3)|NULL|Output|
|status|VARCHAR(32)|NOT NULL|Execution status|
|notes|TEXT|NULL|Notes|



### **qc_records** 

|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|QC ID|
|program_id|UUID|FKprograms.id|Program|
|process_execution_id|UUID|FKprocess_executions.id|Execution|
|inspector_id|UUID|FK users.id|Inspector|
|status|VARCHAR(32)|NOT NULL|PASS/FAIL/HOLD/RELEASED|
|defect_type|VARCHAR(128)|NULL|Defect|
|damaged_meters|NUMERIC(14,3)|NULL|Damaged|
|remarks|TEXT|NULL|Remarks|
|created_at|TIMESTAMPTZ|NOT NULL|Created|



### **rework_requests** 

|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|Rework ID|
|program_id|UUID|FKprograms.id|Program|
|qc_record_id|UUID|FKqc_records.id|QC record|
|rework_type|VARCHAR(64)|NOT NULL|Type|
|reason|TEXT|NOT NULL|Reason|
|requested_by|UUID|FK users.id|Requester|
|approved_by|UUID|FK users.id|Approver|
|status|VARCHAR(32)|NOT NULL|Status|
|created_at|TIMESTAMPTZ|NOT NULL|Created|
|completed_at|TIMESTAMPTZ|NULL|Completed|



### **machine_breakdowns** 

|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|Breakdown ID|
|machine_id|UUID|FK machines.id|Machine|
|program_step_id|UUID|FKprogram_steps.id|Affected step|
|reported_by|UUID|FK users.id|Reporter|
|breakdown_type|VARCHAR(64)|NOT NULL|Type|
|description|TEXT|NULL|Description|
|started_at|TIMESTAMPTZ|NOT NULL|Start|
|resolved_at|TIMESTAMPTZ|NULL|Resolved|
|status|VARCHAR(32)|NOT NULL|OPEN/RESOLVED|
|rerouted_to_machine_id|UUID|FK machines.id|Backupmachine|



### **chemicals** 

|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|Chemical ID|
|chemical_code|VARCHAR(32)|UNIQUE NOT NULL|Chemical code|
|chemical_name|VARCHAR(128)|NOT NULL|Chemical|
|unit|VARCHAR(32)|NOT NULL|Stock unit|
|visual_icon|VARCHAR(128)|NULL|Operator icon|
|color_tag|VARCHAR(32)|NULL|Visual tag|
|is_active|BOOLEAN|DEFAULT TRUE|Active|



### **chemical_transactions** 

|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|---|---|---|---|



|id|UUID|PK|Transaction ID|
|---|---|---|---|
|chemical_id|UUID|FK chemicals.id|Chemical|
|transaction_type|VARCHAR(32)|NOT NULL|RECEIVE/REQUEST/ISSUE/RETURN/ADJUSTMENT|
|quantity|NUMERIC(14,3)|NOT NULL|Quantity|
|unit|VARCHAR(32)|NOT NULL|Unit|
|program_step_id|UUID|FKprogram_steps.id|Step|
|execution_id|UUID|FKprocess_executions.id|Execution|
|requested_by|UUID|FK users.id|Requester|
|fulfilled_by|UUID|FK users.id|Store user|
|created_at|TIMESTAMPTZ|NOT NULL|Time|



### **outward_bills** 

|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|Bill ID|
|outward_bill_id|VARCHAR(32)|UNIQUE NOT NULL|Invoice/gatepass|
|lot_id|UUID|FK inward_lots.id|Lot|
|customer_id|UUID|FK customers.id|Customer|
|dispatched_meters|NUMERIC(14,3)|NOT NULL|Dispatched|
|job_work_rate|NUMERIC(14,2)|NOT NULL|Rate in selected<br>billing unit|
|total_job_work_amount|NUMERIC(14,2)|NOT NULL|Gross amount|
|configured_margin_percent|NUMERIC(6,3)|NOT NULL|Margin%|
|calculated_margin_amount|NUMERIC(14,2)|NOT NULL|Margin|
|dispatch_date|DATE|NOT NULL|Dispatch date|
|created_by|UUID|FK users.id|Creator|
|created_at|TIMESTAMPTZ|NOT NULL|Created|
|billing_unit|VARCHAR(16)|NOT NULL|METER/KG/PIECE|



### **outward_items** 

|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|Line ID|
|outward_bill_id|UUID|FK outward_bills.id|Bill|
|program_id|UUID|FKprograms.id|Program|
|quantity_meters|NUMERIC(14,3)|NOT NULL|Meters|
|quantity_kg|NUMERIC(14,3)|NULL|Kg|
|rate|NUMERIC(14,2)|NOT NULL|Rate|
|amount|NUMERIC(14,2)|NOT NULL|Amount|



### **employees** 

|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|Employee ID|
|employee_code|VARCHAR(32)|UNIQUE NOT NULL|Employee code|
|full_name|VARCHAR(128)|NOT NULL|Name|
|phone|VARCHAR(32)|NULL|Phone|
|email|VARCHAR(255)|NULL|Email|
|role_id|UUID|FK roles.id|Primaryrole|
|monthly_base_salary|NUMERIC(14,2)|NOT NULL|Base salary|
|joining_date|DATE|NULL|Joining|
|status|VARCHAR(32)|NOT NULL|ACTIVE/INACTIVE|
|created_at|TIMESTAMPTZ|NOT NULL|Created|
|updated_at|TIMESTAMPTZ|NOT NULL|Updated|



### **attendance** 

|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|Attendance ID|
|employee_id|UUID|FK employees.id|Employee|
|log_date|DATE|NOT NULL|Shift date|
|status|VARCHAR(16)|NOT NULL|PRESENT/HALF_DAY/ABSENT|
|shift|VARCHAR(32)|NULL|Shift|
|check_in|TIMESTAMPTZ|NULL|Check-in|
|check_out|TIMESTAMPTZ|NULL|Check-out|
|remarks|TEXT|NULL|Remarks|



### **payroll** 

|**Field**|**Type**|**Constraint / Relation**|**Purpose**|
|---|---|---|---|
|id|UUID|PK|Payroll ID|
|employee_id|UUID|FK employees.id|Employee|
|payroll_month|DATE|NOT NULL|Payroll month|
|base_salary|NUMERIC(14,2)|NOT NULL|Base|
|attendance_ratio|NUMERIC(8,5)|NULL|Attendance factor|
|gross_salary|NUMERIC(14,2)|NOT NULL|Gross|
|deductions|NUMERIC(14,2)|DEFAULT 0|Deductions|
|net_salary|NUMERIC(14,2)|NOT NULL|Net|
|status|VARCHAR(32)|NOT NULL|DRAFT/FINAL/PAID|
|created_at|TIMESTAMPTZ|NOT NULL|Created|



## **3. Key Relationships** 

- users.employee_id → employees.id 

- employees.role_id → roles.id 

- role_permissions.role_id → roles.id 

- role_permissions.permission_id → permissions.id 

- inward_lots.customer_id/weaver_id/quality_id → respective masters 

- inward_pieces.lot_id → inward_lots.id 

- shade_splits.lot_id/color_id → inward_lots.id/colors.id 

- recipes.customer_id/weaver_id/quality_id/color_id → respective masters 

- recipe_steps.recipe_id/process_id → recipes.id/processes.id 

- recipe_chemicals.recipe_step_id/chemical_id → recipe_steps.id/chemicals.id 

- programs.lot_id/shade_split_id/recipe_id → respective records 

- program_steps.program_id/process_id → programs.id/processes.id 

- process_executions.program_step_id/machine_id → program_steps.id/machines.id 

- process_executions.program_step_id/machine_id/operator_id → respective records 

- chemical_transactions.execution_id/chemical_id → process_executions.id/chemicals.id 

- qc_records.program_id/process_execution_id/inspector_id → respective records 

- rework_requests.program_id/qc_record_id → respective records 

- machine_breakdowns.machine_id/program_step_id → respective records 

- chemical_transactions.chemical_id/program_step_id/execution_id → respective records 

- outward_bills.lot_id/customer_id → respective records 

- outward_items.outward_bill_id/program_id → respective records 

- attendance.employee_id → employees.id 

- payroll.employee_id → employees.id 

## **4. Security-Critical Database Rules** 

- Clients never connect directly to PostgreSQL or Redis. 

- NestJS is the normal application database access layer. 

- Use a least-privilege PostgreSQL application role; never run normal application traffic as a superuser. 

- Use a separate elevated migration role. 

- Passwords are stored only as secure password hashes. 

- Audit logs are protected from ordinary user modification/deletion. 

- Sensitive HR, payroll, billing and margin data is returned only after backend authorization. 

- Inventory changes occur through transactional inventory_movements rather than arbitrary balance updates. 

- Recipe approval and production history are preserved through revision/state records. 

- Use HTTPS/WSS, encrypted backups, secure sessions and rate limiting. 

- PostgreSQL Row-Level Security can be considered for selected high-value tables as defense in depth after application authorization is implemented. 

## **5. RBAC Mapping** 

|Role|Inwardin<br>g|Lab/Recip<br>e|Approv<br>al|Kanba<br>n|Executio<br>n|Billing|HR/Payro<br>ll|
|---|---|---|---|---|---|---|---|
|Gate Clerk|<br>Create/Read|Read|None|None|None|Read|None|
|Lab Assistant|Read|Create/Edit|None|Read|Read|None|None|
|Mill Master|Full|Full|Full|Full|Full|Full|Full|
|Production<br>Planner|Read|Read|None|Full|Read|Read|None|
|Machine<br>Operator|None|Read|None|None|Assigned<br>Execute/Log|None|None|
|Dispatch/Billi<br>ng|Read|None|None|None|Read|Create/Execut<br>e|None|
|HR Admin|Read|None|None|None|None|Read|Manage|



## **6. Indexes** 

- Unique indexes on business codes/IDs. 

- Indexes on all frequently joined foreign keys. 

- program_steps(program_id, sequence_no). 

- process_executions(machine_id, status). 

- process_executions(operator_id, status). 

- inventory_movements(lot_id, created_at). 

- audit_logs(entity_type, entity_id, created_at). 

- attendance(employee_id, log_date). 

- payroll(employee_id, payroll_month). 

## **7. Concurrency & Integrity Rules** 

- Machine allocation must run in a transaction and re-check machine availability/capacity before commit. 

- Two concurrent allocations cannot reserve the same exclusive machine state. 

- Process completion must verify the execution is active and authorized for the operator. 

- Inventory changes and related program state changes must be atomic. 

- QC hold/release must use explicit allowed state transitions. 

- Outward billing must verify dispatch quantity is available. 

- Final payroll should be immutable or revisioned. 

- Critical API mutations should support idempotency keys. 

## **8. Implementation Notes & Constraints** 

- Whether a person may hold multiple roles. Initial proposal: one primary role. 

- Exact QC Manager and Store Keeper permissions: the Product Tech Doc mentions these roles operationally, but its explicit matrix pages enumerate the seven roles shown above. 

- Exact process-route generation rules and manual planner override rules. 

- Final unit/precision requirements. 

- Whether outward bills may contain multiple lots. 

- Whether PostgreSQL RLS will be enabled for selected records. 

- Backup retention and disaster-recovery targets. 

- Final authentication method. 

Current schema baseline: 33 PostgreSQL tables. The Flutter application's local SQLite outbox is client-side reliability state and is not part of the PostgreSQL business schema. 

## **9. Design Basis** 

The Product Tech Doc supplies the functional database structures and RBAC requirements. This document defines their implementation-level relational representation and is the database source of truth for development. 

