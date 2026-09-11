# MES UNIFIED MOBILE — PHASE 0: CURRENT-STATE AUDIT & TECHNICAL KNOWLEDGE BASE

> **Phase Status:** COMPLETE  
> **Governing Document:** `MES_Unified_Mobile_Roadmap_v1.docx` (Version 1.0, 10 September 2026)  
> **Repository Baseline:** Branch `Web-App-Complete-08/09/26` (Clean working tree, 0 application code changes)  
> **Target Audience:** Engineering Team & Future AI Coding Agents implementing Phases 1–10  
> **Audit Objective:** Establish an immutable, verified architectural source of truth across Backend (NestJS), Database (PostgreSQL/Drizzle), Web (Next.js 14), and Mobile (Flutter) without assumptions or code rediscovery.

---

## 1. Executive Summary & Roadmap Alignment

The MES project represents an industrial textile manufacturing execution system spanning greige goods inwarding, lab shade matching, master dyeing/finishing recipes, visual production scheduling (Kanban), machine-floor execution, breakdown management, and outward dispatch.

### 1.1 Core Roadmap Directives
1. **Unified Application Architecture:** Replace role-specific mobile shells and divergent navigation with **one unified MES Mobile application** where all users share the same navigation philosophy, industrial design language, and terminology.
2. **Permission-Driven UX:** Roles (`MILL_MASTER`, `GATE_CLERK`, `PRODUCTION_PLANNER`, `MACHINE_OPERATOR`, `LAB_ASSISTANT`) are strictly permission bundles. Granular permissions govern menu visibility, route guards, and action buttons.
3. **Backend Authority:** Hiding a button or menu is NOT authorization. The NestJS backend remains the final validation and security authority.
4. **Strict Phase Boundary:** Phase 0 is **Audit and Documentation ONLY**. No source code, schema, migrations, APIs, or UI routes have been modified.

---

## 2. Monorepo Structure & Architecture Map

The workspace repository is located at `c:\Users\ASUS\DeepJiyani\MES\MES` with the following top-level architecture:

```text
MES/
├── .env                       # Global environment config (DB, Redis, JWT, Ports)
├── docker-compose.yml         # Container definitions: PostgreSQL (5432) & Redis (6379)
├── database-schema.sql        # Baseline PostgreSQL DDL dump (33+ baseline tables)
├── docs/                      # Architectural specifications and roadmap
│   ├── MES_Phase_0_Current_State_Audit.md   [THIS DOCUMENT]
│   ├── MES_Product_Architecture_Inward_Workflow_Specification.md
│   ├── Mill_Master_MES_Combined_Product_Blueprint_Final_Development_Baseline.md
│   ├── Mill_Master_MES_Database_Schema_and_Data_Dictionary_Final_Clean.md
│   └── roadmap.md
├── backend/                   # NestJS 10 Monolithic API Server
│   ├── src/
│   │   ├── main.ts            # Entrypoint (Port 3001, globalPrefix: 'api/v1', CORS, Helmet)
│   │   ├── app.module.ts      # Root module wiring 26 business domain modules
│   │   ├── auth/              # Passport JWT strategy, Argon2id hashing, Redis refresh
│   │   ├── common/            # RolesGuard, @Roles decorator, Pagination utils
│   │   ├── drizzle/           # Drizzle ORM module, schema definitions, seed, reset
│   │   ├── notifications/     # Socket.IO PlanningGateway (/planning namespace)
│   │   └── [domain modules]   # customers, weavers, qualities, colors, machines,
│   │                          # chemicals, processes, inward, lab, recipes, programs,
│   │                          # planning, execution, breakdowns, qc, rework, outward,
│   │                          # users, settings, audit, inventory, billing, health
├── web/                       # Next.js 14.2 (App Router) Web Client
│   ├── app/
│   │   ├── (auth)/login/      # Login screen
│   │   └── (dashboard)/       # Authenticated shell layout (Sidebar + Main)
│   │       ├── dashboard/     # Executive overview & KPIs
│   │       ├── customers/     # Customer Master CRUD & Excel Import Modal
│   │       ├── weavers/       # Weaver Master CRUD & Excel Import Modal
│   │       ├── qualities/     # Fabric Quality Master CRUD & Excel Import Modal
│   │       ├── colors/        # Color Master CRUD & Excel Import Modal
│   │       ├── chemicals/     # Chemical Master CRUD & Excel Import Modal
│   │       ├── machines/      # Machine fleet & workstation configuration
│   │       ├── processes/     # Process definitions & technical parameters
│   │       ├── inward/        # Inward Lots, Rolls, Multi-shade splits & Excel Import
│   │       ├── lab/           # Lab Trials, process steps, instructions & approval
│   │       ├── recipes/       # Master Recipe catalog & duplication
│   │       ├── programs/      # Production Programs & Roll allocations
│   │       ├── planning/      # Visual drag-and-drop Kanban & machine allocation
│   │       ├── breakdowns/    # Breakdown alerts, maintenance & machine rerouting
│   │       ├── outward/       # Redirects to /inward; /outward/import manages lot dispatch
│   │       ├── qc/            # Redirects to /planning (QC inspection UI unbuilt)
│   │       └── users/         # User accounts, role assignment & permission tuning
│   ├── components/            # Shared UI components (Sidebar, Modals, Pagination)
│   └── lib/                   # Axios client (api), AuthContext, Excel templates & configs
└── Flutter-app/               # Flutter 3.13+ Mobile Client (Android primary)
    ├── lib/
    │   ├── main.dart          # Entrypoint running ProviderScope(MesShopfloorApp)
    │   ├── core/              # Dio API client, token interceptors, storage, theme
    │   ├── routing/           # GoRouter with AppNavigationShell & NavDestination
    │   └── features/          # auth, dashboard, inward, production, execution,
    │                          # machines, breakdowns, programs, more
    └── test/                  # 14 automated test suites (296 passing tests)
```

---

## 3. Source-of-Truth Domain Catalog ("Where to Look" Guide)

When modifying or implementing any MES domain, future coding agents **MUST** refer to the verified file paths below instead of searching across the repository.

### 3.1 Customer Master
* **Domain:** Master Data — Customers / Parties
* **Backend Module:** `backend/src/customers/`
* **Controller:** `backend/src/customers/customers.controller.ts`
* **Service:** `backend/src/customers/customers.service.ts`
* **DTOs:** `CreateCustomerDto`, `UpdateCustomerDto`, `BulkImportCustomersDto` (`backend/src/customers/dto/`)
* **Database Entity:** `customers` in `backend/src/drizzle/schema/masters.schema.ts`
* **Database Sequence:** `customer_code_seq` (generates `CUST-000001`)
* **Permissions:** `customers:read`, `customers:create`, `customers:update`, `customers:delete`
* **Web UI Page:** `web/app/(dashboard)/customers/page.tsx`
* **Web Excel Import:** `MasterExcelImportModal` configured via `customerConfig` in `web/lib/master-import-configs.ts`
* **Flutter Implementation:** Read-only lookup in `InwardRepository.listCustomers()`; **Master CRUD UI MISSING**.

### 3.2 Weaver Master
* **Domain:** Master Data — Weavers & Sizing Houses
* **Backend Module:** `backend/src/weavers/`
* **Controller:** `backend/src/weavers/weavers.controller.ts`
* **Service:** `backend/src/weavers/weavers.service.ts`
* **DTOs:** `CreateWeaverDto`, `UpdateWeaverDto`, `BulkImportWeaversDto`, `CreateLoomTypeDto`, `CreateQualityRatingDto`
* **Database Entities:** `weavers`, `loom_types`, `quality_ratings` (`backend/src/drizzle/schema/masters.schema.ts`)
* **Database Sequence:** `weaver_code_seq` (generates `WVR-000001`)
* **Permissions:** `weavers:read`, `weavers:create`, `weavers:update`, `weavers:delete`
* **Web UI Page:** `web/app/(dashboard)/weavers/page.tsx`
* **Flutter Implementation:** Read-only lookup in `InwardRepository.listWeavers()`; **Master CRUD UI MISSING**.

### 3.3 Fabric Quality Master
* **Domain:** Master Data — Fabric Qualities / Constructions
* **Backend Module:** `backend/src/qualities/`
* **Controller:** `backend/src/qualities/qualities.controller.ts`
* **Service:** `backend/src/qualities/qualities.service.ts`
* **DTOs:** `CreateQualityDto`, `UpdateQualityDto`, `BulkImportQualitiesDto`, `CreateFabricTypeDto`
* **Database Entities:** `qualities`, `quality_customers` (junction), `fabric_types` (`backend/src/drizzle/schema/masters.schema.ts`)
* **Database Sequence:** `quality_code_seq` (generates `QUAL-000001`)
* **Permissions:** `qualities:read`, `qualities:create`, `qualities:update`, `qualities:delete`
* **Web UI Page:** `web/app/(dashboard)/qualities/page.tsx`
* **Flutter Implementation:** Read-only lookup in `InwardRepository.listQualities()`; **Master CRUD UI MISSING**.

### 3.4 Color Master
* **Domain:** Master Data — Target Shades & Color Swatches
* **Backend Module:** `backend/src/colors/`
* **Controller:** `backend/src/colors/colors.controller.ts`
* **Service:** `backend/src/colors/colors.service.ts`
* **DTOs:** `CreateColorDto`, `UpdateColorDto`, `BulkImportColorsDto`
* **Database Entity:** `colors` (`backend/src/drizzle/schema/masters.schema.ts`)
* **Database Sequence:** `color_code_seq` (generates `CLR-000001`)
* **Permissions:** `colors:read`, `colors:create`, `colors:update`, `colors:delete`
* **Web UI Page:** `web/app/(dashboard)/colors/page.tsx`
* **Flutter Implementation:** Read-only lookup in `InwardRepository.listColors()`; **Master CRUD UI MISSING**.

### 3.5 Chemical Master
* **Domain:** Master Data — Dyes, Auxiliaries & Finishing Agents
* **Backend Module:** `backend/src/chemicals/`
* **Controller:** `backend/src/chemicals/chemicals.controller.ts`
* **Service:** `backend/src/chemicals/chemicals.service.ts`
* **DTOs:** `CreateChemicalDto`, `UpdateChemicalDto`, `BulkImportChemicalsDto`, `CreateChemicalUnitDto`
* **Database Entities:** `chemicals`, `chemical_units`, `chemical_transactions` (`backend/src/drizzle/schema/chemicals.schema.ts`)
* **Database Sequence:** `chemical_code_seq` (generates `CHEM-000001`)
* **Permissions:** `chemicals:read`, `chemicals:create`, `chemicals:update`, `chemicals:delete`
* **Web UI Page:** `web/app/(dashboard)/chemicals/page.tsx`
* **Flutter Implementation:** **COMPLETELY MISSING**.

### 3.6 Machine Master & Fleet
* **Domain:** Master Data & Workstations — Machines & Capacity
* **Backend Module:** `backend/src/machines/`
* **Controller:** `backend/src/machines/machines.controller.ts`
* **Service:** `backend/src/machines/machines.service.ts`
* **DTOs:** `CreateMachineDto`, `UpdateMachineDto`, `CreateMachineClassDto`
* **Database Entities:** `machines`, `machine_classes` (`backend/src/drizzle/schema/masters.schema.ts`)
* **Database Sequence:** `machine_code_seq` (generates `MC-0001`)
* **Permissions:** `machines:read`, `machines:create`, `machines:update`, `machines:delete`
* **Web UI Page:** `web/app/(dashboard)/machines/page.tsx`
* **Flutter Implementation:** `MachinesScreen` (`Flutter-app/lib/features/machines/presentation/machines_screen.dart`) displays read-only status and capacity; **Machine CRUD UI MISSING**.

### 3.7 Process Master & Parameter Catalog
* **Domain:** Master Data — Industrial Processing Steps & Technical Specs
* **Backend Module:** `backend/src/processes/`
* **Controller:** `backend/src/processes/processes.controller.ts`
* **Service:** `backend/src/processes/processes.service.ts`
* **DTOs:** `CreateProcessDto`, `UpdateProcessDto`, `CreateSubProcessDto`, `CreateParameterDto`
* **Database Entities:** `processes`, `sub_processes`, `technical_parameters` (`backend/src/drizzle/schema/masters.schema.ts`)
* **Database Sequences:** `process_code_seq` (`PROC-0001`), `sub_process_code_seq` (`SUBPROC-0001`)
* **Permissions:** `processes:read`, `processes:create`, `processes:update`, `processes:delete`
* **Web UI Page:** `web/app/(dashboard)/processes/page.tsx`
* **Flutter Implementation:** **COMPLETELY MISSING**.

### 3.8 Inward Lots, Rolls & Shade Splits
* **Domain:** Material Receiving & Piece Inventory
* **Backend Module:** `backend/src/inward/`
* **Controller:** `backend/src/inward/inward.controller.ts`
* **Service:** `backend/src/inward/inward.service.ts`
* **DTOs:** `CreateInwardLotDto`, `CreateMultipleInwardLotsDto`, `CreateInwardPieceDto`, `SavePiecesBatchDto`, `CreateShadeSplitDto`, `ImportExcelLotsDto`
* **Database Entities:** `inward_lots`, `inward_pieces`, `shade_splits`, `shade_split_pieces`, `lot_outward_transactions` (`backend/src/drizzle/schema/inward.schema.ts`)
* **Database Sequences:** `lot_id_seq` (`LOT-YYYYMMDD-0001`), `sample_id_seq` (`SMP-YYYYMMDD-0001`)
* **Permissions:** `inward:read`, `inward:create`, `inward:update`, `inward:delete`, `inward:shade_split`
* **Web UI Pages:** 
  - List: `web/app/(dashboard)/inward/page.tsx`
  - Form: `web/app/(dashboard)/inward/new/page.tsx`
  - Detail: `web/app/(dashboard)/inward/[id]/page.tsx`
  - Excel Import: `web/app/(dashboard)/inward/import/page.tsx`
  - Sample: `web/app/(dashboard)/inward/sample/page.tsx`
* **Flutter Implementation:**
  - Form: `InwardFormScreen` & `InwardReviewScreen` (`Flutter-app/lib/features/inward/presentation/`)
  - List: `LotsScreen`
  - Detail: `InwardDetailScreen`
  - Excel Import: **MISSING on Mobile**.
  - Shade Split Creation: **MISSING on Mobile**.

### 3.9 Lab Trials & Process Engineering
* **Domain:** Quality & R&D — Lab Process Development
* **Backend Module:** `backend/src/lab/`
* **Controllers:** `backend/src/lab/lab.controller.ts` & `backend/src/recipes/recipes.controller.ts` (for approve/reject)
* **Services:** `LabService`, `LabOperationsService`, `LabAttachmentsService`
* **Database Entities:** `lab_trials`, `lab_trial_processes`, `lab_trial_operations`, `lab_trial_instructions`, `lab_trial_attachments` (`backend/src/drizzle/schema/lab.schema.ts`)
* **Permissions:** `lab:read`, `lab:create`, `lab:update`, `lab:submit`, `lab:approve`, `lab:delete`
* **Web UI Pages:** `web/app/(dashboard)/lab/page.tsx`, `web/app/(dashboard)/lab/[id]/page.tsx`, `web/app/(dashboard)/lab/new/page.tsx`
* **Flutter Implementation:** **COMPLETELY MISSING**.

### 3.10 Master Recipes
* **Domain:** Quality — Approved Production Recipes
* **Backend Module:** `backend/src/recipes/`
* **Controller:** `backend/src/recipes/recipes.controller.ts`
* **Service:** `backend/src/recipes/recipes.service.ts`
* **Database Entities:** `recipes`, `recipe_steps`, `recipe_chemicals`, `recipe_colors`, `recipe_processes`, `recipe_operations`, `recipe_instructions` (`backend/src/drizzle/schema/recipes.schema.ts`)
* **Permissions:** `recipes:read`, `recipes:create`, `recipes:update`, `recipes:delete`
* **Web UI Pages:** `web/app/(dashboard)/recipes/page.tsx`, `web/app/(dashboard)/recipes/[id]/page.tsx`
* **Flutter Implementation:** Read-only effective recipe query in `ProgramDetailsScreen`; **Recipe catalog & management MISSING**.

### 3.11 Production Programs & Roll Allocation
* **Domain:** Production Planning & Work Orders
* **Backend Module:** `backend/src/programs/`
* **Controller:** `backend/src/programs/programs.controller.ts`
* **Service:** `backend/src/programs/programs.service.ts`
* **Database Entities:** `programs`, `program_steps`, `program_rolls`, `program_recipe_overrides` (`backend/src/drizzle/schema/programs.schema.ts`)
* **Permissions:** `programs:read`, `programs:create`, `programs:update`, `programs:delete`, `programs:history`
* **Web UI Pages:** `web/app/(dashboard)/programs/page.tsx`, `web/app/(dashboard)/programs/[id]/page.tsx`, `web/app/(dashboard)/programs/new/page.tsx`
* **Flutter Implementation:** `ProgramDetailsScreen` (`Flutter-app/lib/features/programs/presentation/program_details_screen.dart`) displays process journey and roll count; **Program Creation & Editing MISSING**.

### 3.12 Planning & Visual Kanban
* **Domain:** Production Scheduling & Machine Allocation
* **Backend Module:** `backend/src/planning/`
* **Controller:** `backend/src/planning/planning.controller.ts`
* **Service:** `backend/src/planning/planning.service.ts`
* **Realtime Gateway:** `PlanningGateway` (`backend/src/notifications/planning.gateway.ts`)
* **Permissions:** `planning:read`, `planning:allocate`, `planning:reroute`
* **Web UI Page:** `web/app/(dashboard)/planning/page.tsx` (Interactive drag-and-drop board)
* **Flutter Implementation:** `DashboardScreen` reads `/planning/kanban` for summary metrics and workstation cards; **Interactive allocation/deallocation board MISSING**.

### 3.13 Production Execution
* **Domain:** Shop-Floor Execution & Parameter Capture
* **Backend Module:** `backend/src/execution/`
* **Controller:** `backend/src/execution/execution.controller.ts`
* **Service:** `backend/src/execution/execution.service.ts`
* **Database Entities:** `process_executions`, `execution_pieces` (`backend/src/drizzle/schema/execution.schema.ts`)
* **Permissions:** `execution:read`, `execution:start`, `execution:complete`
* **Web UI:** Execution details viewed through Program and Machine modals.
* **Flutter Implementation:** `ProductionScreen` & `ProgramDetailsScreen` support starting, pausing, completing steps, and recording actual temperature, speed, input/output meters.

### 3.14 Breakdowns & Maintenance
* **Domain:** Machine Breakdowns & Workload Rerouting
* **Backend Module:** `backend/src/breakdowns/`
* **Controller:** `backend/src/breakdowns/breakdowns.controller.ts`
* **Service:** `backend/src/breakdowns/breakdowns.service.ts`
* **Database Entity:** `machine_breakdowns` (`backend/src/drizzle/schema/qc.schema.ts`)
* **Permissions:** `breakdowns:read`, `breakdowns:create`, `breakdowns:manage`
* **Web UI Page:** `web/app/(dashboard)/breakdowns/page.tsx`
* **Flutter Implementation:** `AlertsScreen` (`Flutter-app/lib/features/breakdowns/presentation/alerts_screen.dart`) supports reporting breakdowns and viewing active alerts; **Rerouting and resolution actions MISSING**.

### 3.15 Outward Transactions
* **Domain:** Finished Goods Dispatch
* **Backend Module:** `backend/src/outward/`
* **Controller:** `backend/src/outward/outward.controller.ts`
* **Service:** `backend/src/outward/outward.service.ts`
* **Database Entities:** `lot_outward_transactions` (`backend/src/drizzle/schema/inward.schema.ts`), `inventory_movements` (`backend/src/drizzle/schema/inventory.schema.ts`), `outward_bills` (unimplemented DDL in `outward.schema.ts`)
* **Permissions:** `outward:read`, `outward:create`, `outward:update`
* **Web UI Page:** `web/app/(dashboard)/outward/import/page.tsx` (navigated via `/inward/[id]` or `/inward`)
* **Flutter Implementation:** **COMPLETELY MISSING**.

### 3.16 User Management & Administration
* **Domain:** Security & RBAC Configuration
* **Backend Module:** `backend/src/users/`
* **Controller:** `backend/src/users/users.controller.ts`
* **Service:** `backend/src/users/users.service.ts`
* **Database Entities:** `users`, `roles`, `permissions`, `role_permissions`, `user_permissions` (`backend/src/drizzle/schema/security.schema.ts`)
* **Permissions:** `users:read`, `users:manage`
* **Web UI Page:** `web/app/(dashboard)/users/page.tsx`
* **Flutter Implementation:** **COMPLETELY MISSING**.

---

## 4. Database Schema & Data Dictionary Map

The system runs on PostgreSQL mapped via Drizzle ORM. 33 core tables constitute the operational schema:

| Table Name | Primary Key | Key Foreign Keys | Unique Constraints | Status / State Fields | Business Constraints |
|---|---|---|---|---|---|
| `customers` | `id` (UUID) | None | `customer_code`, `tax_identifier` | `is_active` (BOOL) | Company name required; Code autogenerated (`CUST-XXXXXX`). |
| `weavers` | `id` (UUID) | None | `weaver_code` | `is_active` (BOOL) | Quality rating in `A+, A, B+, B, C`; Loom type from `loom_types`. |
| `loom_types` | `id` (UUID) | None | `type_name` | `is_active` (BOOL) | Seeded with `RAPPIER, AIRJET, WATERJET, PROJECTILE, SHUTTLE, AUTO_LOOM`. |
| `quality_ratings` | `id` (UUID) | None | `rating_name` | `is_active` (BOOL) | Standard ratings: `A+, A, B+, B, C`. |
| `qualities` | `id` (UUID) | None | `quality_code` | `is_active` (BOOL) | `customer_scope` is `'GLOBAL'` or `'CUSTOMER_SPECIFIC'`. |
| `quality_customers` | `id` (UUID) | `quality_id`, `customer_id` | `(quality_id, customer_id)` | None | Cascade deletes when quality or customer deleted. |
| `fabric_types` | `id` (UUID) | None | `type_name` | `is_active` (BOOL) | Seeded: `Polyester, Cotton, Viscose, Nylon, Silk, Blend, Acrylic`. |
| `colors` | `id` (UUID) | None | `color_code` | `is_active` (BOOL) | Code autogenerated (`CLR-XXXXXX`); Unit default `'KG'`. |
| `machines` | `id` (UUID) | None | `workstation_id` | `status` ('IDLE', 'RUNNING', 'PAUSED', 'BREAKDOWN'), `is_operational` | Optimistic locking via `version` integer column. |
| `machine_classes` | `id` (UUID) | None | `class_name` | `is_active` (BOOL) | Active classes: `JETS, DRUMS, WR, STENTER, ZERO, CALENDER`. |
| `processes` | `id` (UUID) | None | `process_code` | `is_active` (BOOL) | `applicable_parameters` stored as JSONB string array. |
| `sub_processes` | `id` (UUID) | None | `sub_process_code`, `sub_process_name` | `is_active` (BOOL) | Sub-operations belonging to main processes. |
| `technical_parameters` | `id` (VARCHAR) | None | `name` | `is_active` (BOOL) | Categories: `MECHANICAL, CHEMICAL, THERMAL`. |
| `chemicals` | `id` (UUID) | None | `chemical_code` | `is_active` (BOOL) | Visual icon and color tags for shopfloor labeling. |
| `chemical_units` | `id` (UUID) | None | `unit_name` | `is_active` (BOOL) | Units: `%, ml/Kg, ml/ml, g/L, KG, kg, L, mL`. |
| `chemical_transactions` | `id` (UUID) | `chemical_id`, `program_step_id`, `execution_id`, `requested_by`, `fulfilled_by` | None | None | Tracks dispensary requests and shopfloor dosing. |
| `inward_lots` | `id` (UUID) | `parent_lot_id`, `customer_id`, `weaver_id`, `quality_id`, `color_id`, `created_by` | `lot_id` | `status` ('RECEIVED', 'IN_PROCESS', 'COMPLETED'), `outward_status` ('AVAILABLE', 'PARTIALLY_OUTWARDED', 'FULLY_OUTWARDED') | Hierarchical: child lots reference parent lot. Total received meters & takas tracked with remaining unassigned meters. |
| `inward_pieces` | `id` (UUID) | `lot_id` | `barcode` | `status` ('IN_INVENTORY', 'IN_PROCESS', 'COMPLETED'), `lineage_status` ('ACTIVE') | Barcode format: `ROLL-{lot_id}-{piece_number}`. |
| `shade_splits` | `id` (UUID) | `lot_id`, `color_id` | None | `status` ('PENDING', 'PLANNED', 'COMPLETED') | Divides lot yardage into specific color targets. |
| `shade_split_pieces` | `id` (UUID) | `shade_split_id`, `piece_id` | None | None | Maps individual inward rolls to shade allocations. |
| `lot_outward_transactions` | `id` (UUID) | `lot_id`, `created_by` | None | None | Records dispatched takas and meters against child lots. |
| `inventory_movements` | `id` (UUID) | `lot_id`, `piece_id`, `program_id`, `created_by` | None | None | Types: `INWARD_RECEIPT, SHADE_SPLIT, PROCESSING_OUTPUT, LOT_OUTWARD`. |
| `lab_trials` | `id` (UUID) | `customer_id`, `weaver_id`, `quality_id`, `color_id`, `lab_assistant_id`, `approved_by` | `lab_process_id` | `status` ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED') | Structure version `'v1'` or `'v2'`. Multi-process hierarchy. |
| `lab_trial_processes` | `id` (UUID) | `trial_id`, `process_id` | `(trial_id, sequence_no)` | None | Sequence of main processes in trial. |
| `lab_trial_operations` | `id` (UUID) | `trial_process_id`, `operation_type_id` | `(trial_process_id, sequence_no)` | None | Sub-process operation blocks within a process. |
| `lab_trial_instructions` | `id` (UUID) | `operation_id`, `chemical_id`, `color_id` | `(operation_id, sequence_no)` | None | Granular dosing, dosing curves, temperature setpoints. |
| `lab_trial_attachments` | `id` (UUID) | `trial_id`, `uploaded_by` | None | None | File attachments (swatch photos, specs). |
| `recipes` | `id` (UUID) | `customer_id`, `weaver_id`, `quality_id`, `color_id`, `approved_by` | `recipe_id` | `status` ('ACTIVE', 'APPROVED', 'DEACTIVATED') | Generated upon Lab Trial approval. |
| `recipe_steps` | `id` (UUID) | `recipe_id`, `process_id`, `lab_trial_id` | None | None | Target temperature, ramp rate, dwell time, GSM, GLM. |
| `recipe_processes` | `id` (UUID) | `recipe_id`, `process_id` | None | None | Mirrors hierarchical lab trial processes. |
| `recipe_operations` | `id` (UUID) | `recipe_process_id`, `operation_type_id` | None | None | Mirrors hierarchical lab trial operations. |
| `recipe_instructions` | `id` (UUID) | `operation_id`, `chemical_id`, `color_id` | None | None | Mirrors hierarchical lab trial instructions. |
| `programs` | `id` (UUID) | `lot_id`, `shade_split_id`, `recipe_id`, `created_by` | `program_id` | `status` ('PENDING_RECIPE_APPROVAL', 'PENDING_ALLOTMENT', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED') | Optimistic locking via `version`. Expected completion date. |
| `program_steps` | `id` (UUID) | `program_id`, `process_id` | None | `status` ('PENDING_RECIPE_APPROVAL', 'PENDING_ALLOTMENT', 'ALLOCATED', 'IN_PROGRESS', 'COMPLETED', 'BREAKDOWN') | Step-level progression through required machine classes. |
| `program_rolls` | `id` (UUID) | `program_id`, `piece_id` | `(program_id, piece_id)` | None | Exact physical rolls assigned to a production program. |
| `program_recipe_overrides`| `id` (UUID) | `program_id`, `master_recipe_id`, `updated_by` | `program_id` | None | Per-program recipe customizations without mutating master. |
| `process_executions` | `id` (UUID) | `program_step_id`, `machine_id`, `operator_id` | None | `status` ('IN_PROGRESS', 'PAUSED', 'COMPLETED') | Records actual speed, temperature, input/output meters. |
| `execution_pieces` | `id` (UUID) | `execution_id`, `piece_id` | None | `status` ('PROCESSING', 'COMPLETED') | Piece-level input vs output length and weight tracking. |
| `machine_breakdowns` | `id` (UUID) | `machine_id`, `program_step_id`, `reported_by`, `rerouted_to_machine_id` | None | `status` ('REPORTED', 'RESOLVED', 'REROUTED') | Captures downtime, breakdown type, and reroute target. |
| `qc_records` | `id` (UUID) | `program_id`, `process_execution_id`, `inspector_id` | None | `status` ('PASSED', 'HOLD', 'DEFECT') | Defect classification and damaged meter logging. |
| `rework_requests` | `id` (UUID) | `program_id`, `qc_record_id`, `requested_by`, `approved_by` | None | `status` ('REQUESTED', 'APPROVED', 'REJECTED', 'COMPLETED') | Re-dyeing / re-processing authorization workflow. |
| `users` | `id` (UUID) | `employee_id` | `username`, `email`, `phone` | `is_active` (BOOL) | Argon2id hashed password; links to employee profile. |
| `roles` | `id` (UUID) | None | `code` | `is_active` (BOOL) | Active: `MILL_MASTER, GATE_CLERK, LAB_ASSISTANT, PRODUCTION_PLANNER, MACHINE_OPERATOR`. |
| `permissions` | `id` (UUID) | None | `code` | None | 52 active granular system permissions. |
| `role_permissions` | Composite | `role_id`, `permission_id` | `(role_id, permission_id)` | None | Baseline role permission assignments. |
| `user_permissions` | Composite | `user_id`, `permission_id` | `(user_id, permission_id)` | None | Per-user permission overrides. |
| `audit_logs` | `id` (UUID) | `user_id` | None | `result` ('SUCCESS', 'FAILED') | Full tamper-evident audit trail with IP, device, old/new data. |
| `app_settings` | `key` (VARCHAR)| None | Primary Key | None | System-wide branding (logo, mill name, preferences). |

---

## 5. Backend API & Contract Index

The backend exposes REST APIs under `/api/v1` protected by `JwtAuthGuard` and `RolesGuard`.

```mermaid
flowchart LR
    Client[Client: Web / Mobile] -->|HTTP Request + Cookie/Bearer| JWT[JwtAuthGuard]
    JWT -->|Extract user & query permissions| DB[(PostgreSQL)]
    JWT -->|User + Permissions| RG[RolesGuard]
    RG -->|Permitted| Controller[Domain Controller]
    RG -->|Forbidden 403| Error[403 Forbidden Response]
    Controller --> Service[Domain Service]
    Service --> Drizzle[(PostgreSQL Transaction)]
    Service -->|Broadcast| WS[PlanningGateway Socket.IO]
```

### 5.1 Key API Endpoints Catalog

| Domain | Method | Route | Enforced Permission(s) | Fallback Role(s) | Request DTO / Payload | Realtime Event Emitted |
|---|---|---|---|---|---|---|
| **Auth** | `POST` | `/auth/login` | None (Public) | None | `LoginDto` (`username`, `password`) | None |
| **Auth** | `POST` | `/auth/refresh` | None (Public) | None | Cookie or Bearer refresh token | None |
| **Auth** | `POST` | `/auth/logout` | None | Authenticated | None | None |
| **Auth** | `GET` | `/auth/me` | None | Authenticated | None | None |
| **Customers** | `GET` | `/customers` | `customers:read`, `masters:read` | `MILL_MASTER`, `GATE_CLERK`, `LAB_ASSISTANT`, `PRODUCTION_PLANNER` | Query params: `page`, `pageSize`, `search`, `status` | None |
| **Customers** | `POST` | `/customers` | `customers:create`, `masters:create` | `MILL_MASTER`, `GATE_CLERK` | `CreateCustomerDto` (`company_name`, `billing_address`, etc.) | None |
| **Customers** | `POST` | `/customers/bulk-import` | `customers:create`, `masters:create` | `MILL_MASTER`, `GATE_CLERK` | `BulkImportCustomersDto` (`records: ImportCustomerRowDto[]`) | None |
| **Customers** | `PUT` | `/customers/:id` | `customers:update`, `masters:update` | `MILL_MASTER`, `GATE_CLERK` | `UpdateCustomerDto` | None |
| **Customers** | `PATCH` | `/customers/:id/deactivate` | `customers:delete`, `masters:delete` | `MILL_MASTER`, `GATE_CLERK` | None | None |
| **Customers** | `PATCH` | `/customers/:id/reactivate` | `customers:update`, `masters:update` | `MILL_MASTER`, `GATE_CLERK` | None | None |
| **Weavers** | `GET` | `/weavers` | `weavers:read`, `masters:read` | `MILL_MASTER`, `GATE_CLERK`, `LAB_ASSISTANT`, `PRODUCTION_PLANNER` | `PaginationQueryDto` | None |
| **Weavers** | `POST` | `/weavers` | `weavers:create`, `masters:create` | `MILL_MASTER`, `GATE_CLERK` | `CreateWeaverDto` | None |
| **Weavers** | `POST` | `/weavers/bulk-import` | `weavers:create`, `masters:create` | `MILL_MASTER`, `GATE_CLERK` | `BulkImportWeaversDto` | None |
| **Weavers** | `GET` | `/loom-types` | `weavers:read`, `masters:read` | Authenticated | None | None |
| **Qualities** | `GET` | `/qualities` | `qualities:read`, `masters:read` | `MILL_MASTER`, `GATE_CLERK`, `LAB_ASSISTANT`, `PRODUCTION_PLANNER` | `QualitiesQueryDto` | None |
| **Qualities** | `POST` | `/qualities` | `qualities:create`, `masters:create` | `MILL_MASTER` | `CreateQualityDto` | None |
| **Qualities** | `POST` | `/qualities/bulk-import` | `qualities:create`, `masters:create` | `MILL_MASTER` | `BulkImportQualitiesDto` | None |
| **Qualities** | `GET` | `/fabric-types` | `qualities:read`, `masters:read` | Authenticated | None | None |
| **Colors** | `GET` | `/colors` | `colors:read`, `masters:read` | `MILL_MASTER`, `GATE_CLERK`, `LAB_ASSISTANT`, `PRODUCTION_PLANNER` | `PaginationQueryDto` | None |
| **Colors** | `POST` | `/colors` | `colors:create`, `masters:create` | `MILL_MASTER` | `CreateColorDto` | None |
| **Colors** | `POST` | `/colors/bulk-import` | `colors:create`, `masters:create` | `MILL_MASTER` | `BulkImportColorsDto` | None |
| **Chemicals** | `GET` | `/chemicals` | `chemicals:read`, `masters:read` | `MILL_MASTER`, `GATE_CLERK`, `LAB_ASSISTANT`, `PRODUCTION_PLANNER` | `PaginationQueryDto` | None |
| **Chemicals** | `POST` | `/chemicals` | `chemicals:create`, `masters:create` | `MILL_MASTER` | `CreateChemicalDto` | None |
| **Chemicals** | `POST` | `/chemicals/bulk-import` | `chemicals:create`, `masters:create` | `MILL_MASTER` | `BulkImportChemicalsDto` | None |
| **Chemicals** | `GET` | `/chemical-units` | `chemicals:read`, `masters:read` | Authenticated | None | None |
| **Machines** | `GET` | `/machines` | `machines:read`, `masters:read` | `MILL_MASTER`, `GATE_CLERK`, `LAB_ASSISTANT`, `PRODUCTION_PLANNER` | `PaginationQueryDto` | None |
| **Machines** | `POST` | `/machines` | `machines:create`, `masters:create` | `MILL_MASTER` | `CreateMachineDto` | None |
| **Machines** | `GET` | `/machine-classes` | `machines:read`, `masters:read` | Authenticated | None | None |
| **Processes** | `GET` | `/processes` | `processes:read`, `masters:read` | `MILL_MASTER`, `GATE_CLERK`, `LAB_ASSISTANT`, `PRODUCTION_PLANNER` | `PaginationQueryDto` | None |
| **Processes** | `GET` | `/processes/sub-processes` | `processes:read`, `masters:read` | Authenticated | `PaginationQueryDto` | None |
| **Inward** | `GET` | `/inward-lots` | `inward:read`, `inwarding:read` | `MILL_MASTER`, `GATE_CLERK`, `LAB_ASSISTANT`, `PRODUCTION_PLANNER` | `InwardQueryDto` | None |
| **Inward** | `POST` | `/inward-lots` | `inward:create`, `inwarding:create` | `MILL_MASTER`, `GATE_CLERK` | `CreateInwardLotDto` | None |
| **Inward** | `POST` | `/inward-lots/import` | `inward:create`, `inwarding:create` | `MILL_MASTER`, `GATE_CLERK` | `ImportExcelLotsDto` (`rows: [...]`) | None |
| **Inward** | `GET` | `/inward-lots/:id` | `inward:read`, `inwarding:read` | Authenticated | None | None |
| **Inward** | `GET` | `/inward-lots/:id/available-rolls`| `inward:read` | Authenticated | None | None |
| **Inward** | `POST` | `/inward-lots/:id/shade-splits`| `inward:shade_split`, `inward:create`| `MILL_MASTER`, `GATE_CLERK` | `CreateShadeSplitDto` | None |
| **Inward** | `POST` | `/inward-lots/:id/pieces/batch`| `inward:create` | `MILL_MASTER`, `GATE_CLERK` | `SavePiecesBatchDto` | None |
| **Lab** | `GET` | `/lab-trials` | `lab:read` | `MILL_MASTER`, `LAB_ASSISTANT`, `PRODUCTION_PLANNER` | `PaginationQueryDto` | None |
| **Lab** | `POST` | `/lab-trials` | `lab:create` | `MILL_MASTER`, `LAB_ASSISTANT` | `CreateLabTrialDto` | None |
| **Lab** | `POST` | `/lab-trials/:id/approve` | `lab:approve` | `MILL_MASTER` | `ApproveTrialDto` | None |
| **Recipes** | `GET` | `/recipes` | `recipes:read`, `lab:read` | Authenticated | `RecipesQueryDto` | None |
| **Recipes** | `GET` | `/recipes/:id` | `recipes:read`, `lab:read` | Authenticated | None | None |
| **Programs** | `GET` | `/programs` | `programs:read` | Authenticated | `ProgramsQueryDto` | None |
| **Programs** | `POST` | `/programs` | `programs:create` | `MILL_MASTER`, `PRODUCTION_PLANNER` | `CreateProgramDto` | `PROGRAM_CREATED` |
| **Programs** | `POST` | `/programs/direct` | `programs:create` | `MILL_MASTER`, `PRODUCTION_PLANNER` | `CreateProgramDirectDto` | `PROGRAM_CREATED` |
| **Programs** | `GET` | `/programs/:id/history` | `programs:history`, `programs:read`| Authenticated | None | None |
| **Planning** | `GET` | `/planning/kanban` | `planning:read`, `kanban:read` | Authenticated | None | None |
| **Planning** | `POST` | `/planning/allocate` | `planning:allocate`, `kanban:manage` | `MILL_MASTER`, `PRODUCTION_PLANNER` | `AllocateMachineDto` | `MACHINE_ALLOCATED` |
| **Planning** | `POST` | `/planning/deallocate` | `planning:allocate`, `kanban:manage` | `MILL_MASTER`, `PRODUCTION_PLANNER` | `DeallocateMachineDto` | `MACHINE_DEALLOCATED` |
| **Execution** | `POST` | `/executions/:id/start` | `execution:start`, `execution:execute`| `MILL_MASTER`, `MACHINE_OPERATOR` | None | `PROCESS_STARTED` |
| **Execution** | `POST` | `/executions/:id/complete` | `execution:complete`, `execution:execute`| `MILL_MASTER`, `MACHINE_OPERATOR` | `CompleteExecutionDto` | `PROCESS_COMPLETED`, `PROGRAM_READY_FOR_NEXT_STEP` or `PROGRAM_COMPLETED` |
| **Breakdowns** | `POST` | `/breakdowns` | `breakdowns:create` | `MILL_MASTER`, `MACHINE_OPERATOR` | `ReportBreakdownDto` | `BREAKDOWN_REPORTED` |
| **Breakdowns** | `POST` | `/breakdowns/:id/reroute` | `breakdowns:manage`, `planning:reroute`| `MILL_MASTER`, `PRODUCTION_PLANNER` | `RerouteDto` | `PROGRAM_REROUTED` |
| **Breakdowns** | `POST` | `/breakdowns/:id/resolve` | `breakdowns:manage` | `MILL_MASTER`, `PRODUCTION_PLANNER` | None | `MACHINE_RESOLVED` |
| **Outward** | `POST` | `/outward/import-lots` | `outward:create`, `billing:create` | `MILL_MASTER`, `GATE_CLERK`, `PRODUCTION_PLANNER` | `ImportOutwardLotsDto` (`rows: [...]`) | None |
| **Outward** | `GET` | `/outward/lot-transactions/:lotId` | `outward:read`, `billing:read` | Authenticated | None | None |
| **Users** | `GET` | `/users` | `users:read`, `users:manage` | `MILL_MASTER` | `PaginationQueryDto` | None |
| **Users** | `POST` | `/users` | `users:manage` | `MILL_MASTER` | `CreateUserDto` | None |
| **Users** | `GET` | `/users/permissions` | `users:manage` | `MILL_MASTER` | None | None |
| **Settings** | `GET` | `/settings` | None | Authenticated | None | None |
| **Settings** | `PUT` | `/settings` | None | `MILL_MASTER` | Key-value settings JSON | None |

---

## 6. Role & Permission Architecture

The authorization model uses a two-tier hybrid engine:
1. **Dynamic URL Permission Matching (`getRequiredPermissionsForRequest`):** Inspects the HTTP verb and URL regex. If the user's `user.permissions` array contains an authorized code, access is granted.
2. **Fallback `@Roles(...)` metadata:** Checked if no dynamic URL rule matches or for backward compatibility.
3. **Owner Bypass:** `MILL_MASTER` has full bypass access across all guards.

```text
User Token/Session
  └── userId & roleCode
        └── resolveUserPermissions(userId, roleCode)
              ├── If MILL_MASTER -> all 52 system permissions
              ├── If explicit user_permissions exist -> user customized permissions
              └── Else -> role_permissions for user's assigned role
```

### 6.1 Verified Granular Permission Catalog (52 System Permissions)

```text
Customers:
  customers:read, customers:create, customers:update, customers:delete
Weavers:
  weavers:read, weavers:create, weavers:update, weavers:delete
Fabric Qualities:
  qualities:read, qualities:create, qualities:update, qualities:delete
Colors:
  colors:read, colors:create, colors:update, colors:delete
Machines:
  machines:read, machines:create, machines:update, machines:delete
Chemicals:
  chemicals:read, chemicals:create, chemicals:update, chemicals:delete
Processes:
  processes:read, processes:create, processes:update, processes:delete
Inward Lots:
  inward:read, inward:create, inward:update, inward:delete, inward:shade_split
Lab Trials:
  lab:read, lab:create, lab:update, lab:submit, lab:approve, lab:delete
Master Recipes:
  recipes:read, recipes:create, recipes:update, recipes:delete
Programs:
  programs:read, programs:create, programs:update, programs:delete, programs:history
Planning / Kanban:
  planning:read, planning:allocate, planning:reroute
Production Execution:
  execution:read, execution:start, execution:complete
Breakdowns:
  breakdowns:read, breakdowns:create, breakdowns:manage
Outward:
  outward:read, outward:create, outward:update
Administration:
  users:read, users:manage
```

### 6.2 Baseline Role Permission Matrix

| Module / Scope | MILL_MASTER | GATE_CLERK | PRODUCTION_PLANNER | MACHINE_OPERATOR | LAB_ASSISTANT |
|---|:---:|:---:|:---:|:---:|:---:|
| **Customers** | Read, Create, Edit, Delete | Read, Create, Edit | Read | — | — |
| **Weavers** | Read, Create, Edit, Delete | Read, Create, Edit | Read | — | — |
| **Qualities** | Read, Create, Edit, Delete | Read | Read | — | Read |
| **Colors** | Read, Create, Edit, Delete | Read | Read | — | Read |
| **Machines** | Read, Create, Edit, Delete | Read | Read, Create, Edit | Read | Read |
| **Chemicals** | Read, Create, Edit, Delete | Read | Read | — | Read |
| **Processes** | Read, Create, Edit, Delete | Read | Read | — | Read |
| **Inward & Shade Split** | Full Inward & Shade Split | Full Inward & Shade Split | Read, Shade Split | — | Read |
| **Lab Trials** | Full (including Approve) | — | Read | — | Full (Submit, no Approve) |
| **Master Recipes** | Full | — | Read | Read | Read, Create |
| **Programs** | Full | Read | Read, Create, Edit, History | Read | Read |
| **Planning & Kanban** | Full (Allocate, Reroute) | — | Full (Allocate, Reroute) | Read | Read |
| **Execution** | Read, Start, Complete | — | Read | Read, Start, Complete | Read |
| **Breakdowns** | Report, Reroute, Resolve | — | Read, Reroute, Resolve | Read, Report Breakdown | — |
| **Outward** | Full Outward | Read, Create Outward | Read Outward | — | — |
| **Administration** | Read, Manage Users | — | — | — | — |

---

## 7. Excel Import Architecture Map

Excel import is a foundational MES capability. 7 distinct entities support Excel spreadsheets:

```mermaid
flowchart TD
    File[Uploaded Excel File .xlsx / .xls] --> Parser[Client-Side Parser: SheetJS / xlsx]
    Parser --> Norm[Header Normalization & Alias Matching]
    Norm --> Val1[Required Field & Format Validation]
    Val1 --> Val2[Intra-File Duplicate Detection]
    Val2 --> Val3[Database Duplicate Detection]
    Val3 --> Preview[Interactive Preview & Error Table]
    Preview --> Confirm[User Confirms Clean Batch]
    Confirm --> API[POST to Backend Endpoint with JSON Payload]
    API --> Tx[Atomic PostgreSQL Transaction]
    Tx --> Commit[Created Records + Audit Log]
```

### 7.1 Detailed Master Import Specification

| Master | Web Route & Trigger | Backend API Endpoint | DTO Class | Required Columns | Recognized Aliases | Backend Code Gen | Duplicate Rule |
|---|---|---|---|---|---|---|---|
| **Customer** | `/customers` (Import button) | `POST /customers/bulk-import` | `BulkImportCustomersDto` | `Company Name` | `Customer Name`, `Company`, `Party Name` | `customer_code_seq` (`CUST-XXXXXX`) | Case-insensitive name, code, tax_identifier |
| **Weaver** | `/weavers` (Import button) | `POST /weavers/bulk-import` | `BulkImportWeaversDto` | `Weaver Name` | `Party Name`, `Weaver`, `Mill Name` | `weaver_code_seq` (`WVR-XXXXXX`) | Case-insensitive name, code |
| **Quality** | `/qualities` (Import button) | `POST /qualities/bulk-import` | `BulkImportQualitiesDto` | `Quality Name` | `Fabric Quality`, `Quality`, `Sort Name` | `quality_code_seq` (`QUAL-XXXXXX`) | Case-insensitive name, code |
| **Color** | `/colors` (Import button) | `POST /colors/bulk-import` | `BulkImportColorsDto` | `Color Name` | `Shade Name`, `Color`, `Shade` | `color_code_seq` (`CLR-XXXXXX`) | Case-insensitive name, code |
| **Chemical** | `/chemicals` (Import button) | `POST /chemicals/bulk-import` | `BulkImportChemicalsDto` | `Chemical Name` | `Item Name`, `Dye Name`, `Chemical` | `chemical_code_seq` (`CHEM-XXXXXX`) | Case-insensitive name, code |
| **Inward Lots** | `/inward/import` (Dedicated page) | `POST /inward-lots/import` | `ImportExcelLotsDto` | `Party Name`, `Quality Name`, `Takas`, `Meters` | `Customer`, `Lot Number`, `Challan`, `Length` | `lot_id_seq`, `sample_id_seq` | Lot Number / Challan unique within customer |
| **Outward Lots**| `/outward/import` (Dedicated page) | `POST /outward/import-lots` | `ImportOutwardLotsDto` | `Lot Number`, `Outward Takas`, `Outward Meters` | `Lot No`, `Takas`, `Meters`, `Dispatch Date` | None (matches existing child lot) | Takas/Meters cannot exceed remaining balance |

* **Machines & Processes:** Do NOT support Excel import in the current architecture.

---

## 8. MES Production Lifecycle Audit

```mermaid
stateDiagram-v2
    [*] --> Inward: Material Transfer / Sample
    Inward --> LotCreated: Takas, Meters & Auto-generated Rolls
    LotCreated --> ShadeSplitting: Disaggregate by Color
    ShadeSplitting --> ProgramDraft: Link to Approved Recipe
    ProgramDraft --> PENDING_ALLOTMENT: Recipe Approved
    ProgramDraft --> PENDING_RECIPE_APPROVAL: Recipe Unapproved
    PENDING_RECIPE_APPROVAL --> PENDING_ALLOTMENT: Lab Trial Approved
    PENDING_ALLOTMENT --> ALLOCATED: Planner allocates to Machine
    ALLOCATED --> IN_PROGRESS: Operator Starts Execution
    IN_PROGRESS --> BREAKDOWN: Breakdown Reported
    BREAKDOWN --> ALLOCATED: Rerouted to Machine
    BREAKDOWN --> IN_PROGRESS: Breakdown Resolved
    IN_PROGRESS --> StepCompleted: Complete Step & Log Output Meters
    StepCompleted --> PENDING_ALLOTMENT: Next Step in Sequence
    StepCompleted --> COMPLETED: Final Step Finished
    COMPLETED --> AVAILABLE: Finished Fabric Inventory
    AVAILABLE --> PARTIALLY_OUTWARDED: Partial Dispatch
    PARTIALLY_OUTWARDED --> FULLY_OUTWARDED: Final Dispatch
    AVAILABLE --> FULLY_OUTWARDED: 100% Outwarded
```

### 8.1 Lifecycle Stage Audit Table

| Stage | Exists? | Primary Entity | Controlling API | Permissions | Web Location | Flutter Location | State Transitions |
|---|:---:|---|---|---|---|---|---|
| **1. Inwarding** | YES | `inward_lots`, `inward_pieces` | `POST /inward-lots`, `POST /inward-lots/import` | `inward:create` | `/inward/new`, `/inward/import` | `InwardFormScreen` | Status becomes `RECEIVED`. Rolls auto-generated with barcodes. |
| **2. Shade Splitting** | YES | `shade_splits`, `shade_split_pieces` | `POST /inward-lots/:id/shade-splits` | `inward:shade_split` | `/inward/[id]` | **MISSING** | Divides lot unassigned meters into color allocations. |
| **3. Lab Shade Formulation** | YES | `lab_trials`, instructions | `POST /lab-trials`, `POST /lab-trials/:id/approve` | `lab:create`, `lab:approve` | `/lab/new`, `/lab/[id]` | **MISSING** | `DRAFT` → `SUBMITTED` → `APPROVED` (creates `recipes` entry). |
| **4. Program Creation** | YES | `programs`, `program_steps`, `program_rolls` | `POST /programs`, `POST /programs/direct` | `programs:create` | `/programs/new` | **MISSING** | `PENDING_ALLOTMENT` (or `PENDING_RECIPE_APPROVAL`). Steps generated. |
| **5. Machine Allocation** | YES | `machines`, `program_steps` | `POST /planning/allocate` | `planning:allocate` | `/planning` (Kanban) | **MISSING** | Step becomes `ALLOCATED`; machine assigned. |
| **6. Shopfloor Execution** | YES | `process_executions`, `execution_pieces` | `POST /executions/:id/start`, `/complete` | `execution:start`, `execution:complete` | Modals in `/planning`, `/programs/[id]` | `ProductionScreen`, `ProgramDetailsScreen` | Machine `RUNNING`, Step `IN_PROGRESS` → `COMPLETED`. |
| **7. Breakdowns & Rerouting** | YES | `machine_breakdowns` | `POST /breakdowns`, `/reroute`, `/resolve` | `breakdowns:create`, `breakdowns:manage` | `/breakdowns` | `AlertsScreen` (Report only) | Machine `BREAKDOWN`, Step rerouted or resolved to `IDLE`. |
| **8. Program Completion** | YES | `programs`, `inward_lots` | Auto-computed on final step complete | `execution:complete` | `/programs/[id]` | `ProgramDetailsScreen` | Program status `COMPLETED`, Lot status `COMPLETED`. |
| **9. Outward Dispatch** | YES | `lot_outward_transactions`, `inventory_movements` | `POST /outward/import-lots` | `outward:create` | `/outward/import` | **MISSING** | Lot `outward_status`: `AVAILABLE` → `PARTIALLY_OUTWARDED` → `FULLY_OUTWARDED`. |
| **10. Outward Invoicing / Billing** | NO | `outward_bills` (schema only) | None (`BillingModule` is `{}`) | `billing:create` (unwired) | None (`/outward` redirects to `/inward`) | **MISSING** | **Unimplemented backend stub**. |

---

## 9. Traceability & Lineage Audit

Can the system trace a finished piece of fabric back to its origin?

| Lineage Link | Database Relationship | API / Endpoint Verification | Status | Audit Finding |
|---|---|---|:---:|---|
| **Customer → Inward Lot** | `inward_lots.customer_id` → `customers.id` | `GET /inward-lots/:id` | **Existing** | Fully linked and displayed on lot header. |
| **Inward Lot → Rolls / Pieces** | `inward_pieces.lot_id` → `inward_lots.id` | `GET /inward-lots/:id/pieces` | **Existing** | 100% serialized with barcode `ROLL-{lot_id}-{idx}`. |
| **Rolls → Shade Split** | `shade_split_pieces.piece_id` & `shade_split_id` | `GET /inward-lots/:id/shade-splits` | **Existing** | Junction table links exact rolls to shade color. |
| **Shade Split → Program** | `programs.shade_split_id` & `programs.lot_id` | `GET /programs/:id` | **Existing** | Direct foreign keys on `programs` table. |
| **Program → Program Rolls** | `program_rolls.piece_id` → `inward_pieces.id` | `GET /programs/:id` (returns `assigned_rolls`) | **Existing** | Direct junction table preserving roll identity. |
| **Program → Recipe / Lab Trial** | `programs.recipe_id` → `recipes.id` | `GET /programs/:id/effective-recipe` | **Existing** | Links to approved recipe or program override. |
| **Program → Process Steps** | `program_steps.program_id` → `processes.id` | `GET /programs/:id` | **Existing** | Ordered sequence with machine class requirements. |
| **Process Step → Execution** | `process_executions.program_step_id` | `GET /executions?program_step_id=...` | **Existing** | Captures operator, machine, time, speed, temp. |
| **Execution → Execution Pieces** | `execution_pieces.execution_id` & `piece_id` | `GET /executions/:id` | **Existing** | Tracks piece input vs output length and weight. |
| **Execution → Breakdown / QC** | `machine_breakdowns.program_step_id`, `qc_records.process_execution_id` | `GET /breakdowns`, `GET /qc` | **Existing** | Foreign keys link exceptions to specific step/execution. |
| **Completion → Outward** | `lot_outward_transactions.lot_id` → `inward_lots.id` | `GET /outward/lot-transactions/:lotId` | **Partial** | Outward links to the **Lot**, NOT individual rolls or programs. Individual roll-level outward lineage does not exist. |

---

## 10. Web Navigation & Route Hierarchy

The Web navigation is defined in `web/components/ui/Sidebar.tsx` organized into 7 functional groups:

```text
Sidebar Navigation Hierarchy:
├── Dashboard                 [/dashboard]           Roles: MILL_MASTER, PRODUCTION_PLANNER, GATE_CLERK
├── Materials & Inventory
│   ├── Inward Lots           [/inward]              Roles: MILL_MASTER, GATE_CLERK, LAB_ASSISTANT, PRODUCTION_PLANNER
│   └── Inward Sample         [/inward/sample]       Roles: MILL_MASTER, GATE_CLERK, LAB_ASSISTANT, PRODUCTION_PLANNER
├── Quality
│   ├── Lab Trials            [/lab]                 Roles: MILL_MASTER, LAB_ASSISTANT, PRODUCTION_PLANNER
│   └── Master Recipes        [/recipes]             Roles: MILL_MASTER, LAB_ASSISTANT, PRODUCTION_PLANNER, MACHINE_OPERATOR
├── Production
│   ├── Programs              [/programs]            Roles: MILL_MASTER, PRODUCTION_PLANNER, LAB_ASSISTANT, GATE_CLERK, MACHINE_OPERATOR
│   └── Planning / Kanban     [/planning]            Roles: MILL_MASTER, PRODUCTION_PLANNER, LAB_ASSISTANT, MACHINE_OPERATOR
├── Breakdowns & Maintenance  [/breakdowns]          Roles: MILL_MASTER, PRODUCTION_PLANNER, MACHINE_OPERATOR
├── Masters
│   ├── Customers             [/customers]           Roles: MILL_MASTER, GATE_CLERK
│   ├── Weavers               [/weavers]             Roles: MILL_MASTER, GATE_CLERK
│   ├── Fabric Qualities      [/qualities]           Roles: MILL_MASTER
│   ├── Colors                [/colors]              Roles: MILL_MASTER
│   ├── Processes             [/processes]           Roles: MILL_MASTER
│   ├── Machines              [/machines]            Roles: MILL_MASTER
│   └── Chemicals             [/chemicals]           Roles: MILL_MASTER
└── Administration
    └── User Management       [/users]               Roles: MILL_MASTER
```

* **Hidden/Redirected Routes:**
  - `/outward` redirects to `/inward` (Outward transactions are imported via `/outward/import`).
  - `/qc` redirects to `/planning` (No dedicated inspection page).

---

## 11. Flutter Current-State Audit

The current Flutter application is located at `MES/Flutter-app` with 296 passing tests.

### 11.1 Architectural Evaluation
* **Architecture:** Feature-first structure (`core`, `features`, `routing`).
* **State Management:** Riverpod (`flutter_riverpod: ^3.4.3`).
* **Networking:** Dio (`dio: ^5.11.1`) with JWT auth interceptor and token auto-refresh.
* **Storage:** `flutter_secure_storage: ^11.0.0` securely storing tokens and credentials.
* **Realtime:** `socket_io_client: ^3.1.6` connected to `${API_URL}/planning`.
* **Routing:** `go_router: ^18.0.1` with `AppNavigationShell` rendering Material 3 `NavigationBar`.

### 11.2 Key Flutter Limitations & Role Segregation
* **Role-Specific Navigation Shells:** `RoleNavigationConfig.getDestinationsForRole()` switches the entire bottom navigation bar:
  - `MILL_MASTER`: `[Home, Production, Machines, Alerts, History, More]` (6 tabs)
  - `GATE_CLERK`: `[Home, Inward, Lots, History, More]` (5 tabs)
* **Separate Home Screens:**
  - Gate Clerk sees `GateClerkHomeScreen` at `/home`.
  - Mill Master sees `DashboardScreen` at `/home`.
* **Hardcoded Role Guards:** `app_router.dart` checks `if (role == MesRole.gateClerk) { block /production, /machines, /alerts, /programs }`.
* **Ignored Permissions:** Even though `UserModel` parses `permissions` from JWT/login response, **Flutter routing and navigation completely ignore permissions** and rely purely on role strings.

### 11.3 Flutter Capability Inventory

| Subsystem | Existing & Reusable | Needs Modification | Missing / Needs Implementation |
|---|---|---|---|
| **Auth & Session** | `authNotifierProvider`, Dio token refresh, secure storage | None | None |
| **Design System** | Industrial typography, status chips, responsive cards, dark theme | None | Extend for Master CRUD forms & tables |
| **Navigation** | `AppNavigationShell`, `GoRouter` setup | Refactor from role-based to **permission-driven unified shell** | Permission-filtered menu & route guards |
| **Masters** | Lookup models for dropdowns (`CustomerLookupModel`, etc.) | None | **All Master CRUD screens & Excel import** |
| **Inward** | `InwardFormScreen`, `InwardReviewScreen`, `LotsScreen`, `InwardDetailScreen` | Adapt navigation into unified shell | Shade splitting UI, Excel lot import |
| **Programs** | `ProgramDetailsScreen` (journey, parameters) | Wire into unified Planning domain | Program creation (`POST /programs`, `/direct`) |
| **Planning** | Kanban stats reading in Dashboard | None | **Visual drag-and-drop machine allocation** |
| **Execution** | `ProductionScreen`, Step Start/Complete dialogs | Preserve working execution logic | Support piece-by-piece barcode scanning |
| **Machines** | `MachinesScreen` (workstation fleet & status) | None | Machine CRUD & capacity editing |
| **Breakdowns** | `AlertsScreen` (report breakdown) | Add reroute & resolve actions | Reroute machine picker |
| **Outward** | None | None | **Outward lots list & import screen** |
| **Admin** | None | None | **User management & permission editor** |

---

## 12. Web / Backend vs Flutter Capability Matrix

| Capability | Backend API | Web UI | Flutter Mobile | Required Permission | Mobile Status | Strategic Action for Mobile |
|---|:---:|:---:|:---:|---|:---:|---|
| **Customer Master** | Existing | Existing | Missing | `customers:read`, `customers:create` | Missing | Phase 3: Add Customer CRUD & Import |
| **Weaver Master** | Existing | Existing | Missing | `weavers:read`, `weavers:create` | Missing | Phase 3: Add Weaver CRUD & Import |
| **Quality Master** | Existing | Existing | Missing | `qualities:read`, `qualities:create` | Missing | Phase 3: Add Quality CRUD & Import |
| **Color Master** | Existing | Existing | Missing | `colors:read`, `colors:create` | Missing | Phase 3: Add Color CRUD & Import |
| **Chemical Master** | Existing | Existing | Missing | `chemicals:read`, `chemicals:create` | Missing | Phase 3: Add Chemical CRUD & Import |
| **Machine Master** | Existing | Existing | Partial | `machines:read`, `machines:create` | Partial | Phase 6: Expand read-only to CRUD |
| **Process Master** | Existing | Existing | Missing | `processes:read`, `processes:create` | Missing | Phase 5: Add Process parameter view |
| **Excel Import** | Existing | Existing | Missing | Master/Inward Create Perms | Missing | Phase 3/4: Add per-master Excel import |
| **Inward Lots** | Existing | Existing | Existing | `inward:read`, `inward:create` | Existing | Phase 4: Preserve & integrate |
| **Shade Splitting** | Existing | Existing | Missing | `inward:shade_split` | Missing | Phase 4: Add roll shade split flow |
| **Lab Trials** | Existing | Existing | Missing | `lab:read`, `lab:create`, `lab:approve` | Missing | Phase 5/7: Add lab formulation/approval |
| **Master Recipes** | Existing | Existing | Partial | `recipes:read`, `recipes:create` | Partial | Phase 5: Expand recipe catalog |
| **Program Creation**| Existing | Existing | Missing | `programs:create` | Missing | Phase 5: Add Program creation |
| **Machine Allocation**| Existing | Existing | Missing | `planning:allocate` | Missing | Phase 5: Add machine scheduling |
| **Shop Execution** | Existing | Existing | Existing | `execution:start`, `execution:complete`| Existing | Phase 6: Preserve & polish |
| **Breakdowns** | Existing | Existing | Partial | `breakdowns:create`, `breakdowns:manage` | Partial | Phase 6: Add rerouting & resolve |
| **Outward Dispatch**| Existing | Existing | Missing | `outward:create` | Missing | Phase 8: Add Outward import & history |
| **User Administration**| Existing| Existing | Missing | `users:manage` | Missing | Phase 9: Add mobile user management |
| **QC Inspection** | Existing | Missing | Missing | `qc:create`, `qc:release` | Missing | Unbuilt in Web; low priority |
| **Billing & Invoices**| Missing | Missing | Missing | `billing:create` (unwired) | Missing | Backend gap; outside MVP |
| **Reports** | Missing | Missing | Missing | None | Missing | Backend gap; future roadmap |

---

## 13. Backend Gap Register

These items represent discrepancies or missing capabilities in the backend that future mobile phases may encounter:

### Gap 1: No Single/Manual Outward API Endpoint
* **Classification:** Confirmed Gap
* **Evidence:** `OutwardController` only has `POST /outward/import-lots` (accepting an array of rows from Excel) and `GET /outward/lot-transactions/:lotId`.
* **Impact:** A mobile operator wanting to dispatch a single lot manually must either wrap the request in a 1-item array to `import-lots` or a dedicated `POST /outward/dispatch` endpoint must be added.
* **Priority:** Medium (needed in Phase 8).
* **Workaround:** Mobile can send `POST /outward/import-lots` with `{ rows: [singleRow] }` without backend change.

### Gap 2: Missing Machine and Process Excel Import
* **Classification:** Confirmed Architecture Reality (Not necessarily a defect)
* **Evidence:** No `bulk-import` endpoints exist in `MachinesController` or `ProcesssController`.
* **Impact:** Machines and Processes must remain manual-only CRUD on mobile unless bulk APIs are introduced.
* **Priority:** Low.

### Gap 3: Unimplemented Billing & Invoicing Module
* **Classification:** Confirmed Gap (Deferred Phase)
* **Evidence:** `BillingModule` is empty (`{}`). `outward_bills` and `outward_items` tables are defined in DDL but not managed by any service or controller.
* **Impact:** Commercial outward billing cannot be executed from mobile.
* **Strategic Direction:** Keep Outward strictly operational (lot dispatch and takas/meters reduction). Do NOT invent billing in Flutter.

### Gap 4: Multipart Excel Upload vs Client-Side JSON Parsing
* **Classification:** Architectural Decision
* **Evidence:** All 5 master bulk-import endpoints (`/customers/bulk-import`, etc.) accept JSON `{ records: [...] }`. Web parses `.xlsx` files client-side using `xlsx`.
* **Impact:** Flutter can either parse Excel files on-device using a Dart library (`excel` package) or require the backend to support `multipart/form-data`.
* **Recommendation:** Use on-device Dart Excel parsing to preserve 100% backend API compatibility with zero backend modifications.

---

## 14. Terminology Audit & Normalization Map

To prevent UI confusion between Web, Mobile, and Backend, the following terminology conventions are frozen for Phase 1 onwards:

| Backend / DB Term | Web UI Term | Current Flutter Term | Recommended Unified Mobile Term | Justification |
|---|---|---|---|---|
| `machines` / `workstation_id` | Machines | Workstations | **Machines** | Aligns with Web sidebar and industrial shopfloor vernacular. |
| `inward_lots` | Inward Lots | Inward / Lots | **Inward Lots** | Clear distinction between new receiving and existing lot inventory. |
| `inward_pieces` / `takas` | Takas / Pieces | Takas / Rolls | **Takas (Count) / Rolls (Items)**| "Takas" for count of rolls; "Rolls" for serialized physical barcodes. |
| `recipes` | Master Recipes | Master Recipes | **Master Recipes** | Clearly distinguishes master recipes from program-specific overrides. |
| `lab_trials` | Lab Trials | (None) | **Lab Trials** | Universal term across blueprint and Web UI. |
| `qualities` | Fabric Qualities | Qualities | **Fabric Qualities** | Standard industrial phrasing; prevents confusion with "Quality Control". |
| `machine_breakdowns` | Breakdowns & Maintenance | Alerts | **Breakdowns** | "Breakdowns" describes the actual event; "Alerts" is overly generic. |
| `lot_outward_transactions` | Outward Transactions | (None) | **Outward** | Aligns with target lifecycle: Inward → Production → Outward. |
| `planning/kanban` | Planning / Kanban | (None) | **Planning** | Represents the scheduling and machine allocation domain. |

---

## 15. Security & Authorization Audit Findings

1. **Role-Based vs Permission-Based Mobile Shell:**
   - *Current Flaw:* Flutter checks `MesRole.fromString(user.role)` and swaps navigation bars.
   - *Target Fix (Phase 1):* Flutter must evaluate `user.permissions` for each navigation destination and action button.
2. **Web Direct Route Guards:**
   - *Current Finding:* Web relies on `Sidebar.tsx` hiding menu items and API 403 responses. Next.js router middleware does not enforce page-level permissions on direct URL hits.
   - *Mobile Implication:* Flutter GoRouter **MUST** implement strict route redirect guards checking `hasPermission()` before activating any route.
3. **Hard-coded Role Checks in Web UI:**
   - *Current Finding:* Several Web pages (e.g. `customers/page.tsx`) check `user.role === 'MILL_MASTER' || user.role === 'GATE_CLERK'` instead of `hasPermission('customers:create')`.
   - *Mobile Implication:* Mobile must avoid replicating hard-coded role checks and strictly use `hasPermission()`.

---

## 16. Proposed Unified Mobile Navigation Architecture

### 16.1 Navigation Philosophy
* **One Mobile Shell:** No more role-specific bottom bars.
* **Persistent Bottom Navigation:** 4 or 5 primary destinations covering high-frequency workflows.
* **Permission-Filtered Hierarchy:** A comprehensive navigation drawer or "More" menu displaying all authorized domains and submenus.
* **Visual Status & Industrial Ergonomics:** High-contrast status badges, touch targets ≥ 48dp, responsive layout at 360dp, 390dp, and 412dp widths.

### 16.2 Proposed Mobile Navigation Tree

```text
MES Mobile Unified Shell:
├── [Bottom Tab 1] Home / Dashboard     (All authenticated users)
├── [Bottom Tab 2] Inward               (Perm: inward:read)
│   ├── Inward Lots List
│   ├── New Inward Lot                  (Perm: inward:create)
│   └── Outward Dispatch                (Perm: outward:create)
├── [Bottom Tab 3] Production           (Perm: execution:read or programs:read)
│   ├── Active Shopfloor Execution      (Perm: execution:read)
│   ├── Planning & Machine Queue        (Perm: planning:read)
│   └── Programs Catalog                (Perm: programs:read)
├── [Bottom Tab 4] Breakdowns           (Perm: breakdowns:read or breakdowns:create)
│   ├── Active Breakdowns
│   └── Report Breakdown                (Perm: breakdowns:create)
└── [Bottom Tab 5] Menu / More          (All authenticated users)
    ├── Master Data
    │   ├── Customers                   (Perm: customers:read)
    │   ├── Weavers                     (Perm: weavers:read)
    │   ├── Fabric Qualities            (Perm: qualities:read)
    │   ├── Colors                      (Perm: colors:read)
    │   ├── Chemicals                   (Perm: chemicals:read)
    │   └── Machines                    (Perm: machines:read)
    ├── Quality & R&D
    │   ├── Lab Trials                  (Perm: lab:read)
    │   └── Master Recipes              (Perm: recipes:read)
    ├── History & Traceability
    │   ├── Execution History           (Perm: execution:read)
    │   └── Lot Outward History         (Perm: outward:read)
    ├── Administration
    │   ├── User Management             (Perm: users:manage)
    │   └── Mill Settings               (Role: MILL_MASTER)
    ├── User Profile & Permissions
    └── Sign Out
```

### 16.3 Flutter Route Migration Plan

| Existing Flutter Route | Existing Target Screen | Proposed Unified Route | Unified Target Screen | Guard Permission |
|---|---|---|---|---|
| `/splash` | `SplashScreen` | `/splash` | `SplashScreen` | Public |
| `/login` | `LoginScreen` | `/login` | `LoginScreen` | Public |
| `/home` (Gate Clerk) | `GateClerkHomeScreen` | `/home` | Unified `DashboardScreen` (with role-adapted metric widgets) | Authenticated |
| `/home` (Mill Master) | `DashboardScreen` | `/home` | Unified `DashboardScreen` | Authenticated |
| `/inward` | `InwardFormScreen` | `/inward/new` | `InwardFormScreen` | `inward:create` |
| `/lots` | `LotsScreen` | `/inward/lots` | `LotsScreen` | `inward:read` |
| `/inward-lots/:id` | `InwardDetailScreen` | `/inward/lots/:id` | `InwardDetailScreen` | `inward:read` |
| `/production` | `ProductionScreen` | `/production` | `ProductionScreen` | `execution:read` |
| `/programs/:id` | `ProgramDetailsScreen` | `/programs/:id` | `ProgramDetailsScreen` | `programs:read` |
| `/machines` | `MachinesScreen` | `/machines` | `MachinesScreen` | `machines:read` |
| `/alerts` | `AlertsScreen` | `/breakdowns` | `AlertsScreen` (renamed to `BreakdownsScreen`) | `breakdowns:read` |
| `/history` | `ExecutionHistoryScreen` | `/history` | `ExecutionHistoryScreen` | `execution:read` |
| `/history/:id` | `ExecutionDetailScreen` | `/history/:id` | `ExecutionDetailScreen` | `execution:read` |
| `/more` | `MoreScreen` | `/more` | `UnifiedMenuScreen` | Authenticated |
| *(New)* | *(New)* | `/masters/customers` | `CustomerListScreen` | `customers:read` |
| *(New)* | *(New)* | `/masters/weavers` | `WeaverListScreen` | `weavers:read` |
| *(New)* | *(New)* | `/masters/qualities` | `QualityListScreen` | `qualities:read` |
| *(New)* | *(New)* | `/masters/colors` | `ColorListScreen` | `colors:read` |
| *(New)* | *(New)* | `/masters/chemicals` | `ChemicalListScreen` | `chemicals:read` |
| *(New)* | *(New)* | `/outward` | `OutwardLotsScreen` | `outward:read` |
| *(New)* | *(New)* | `/admin/users` | `UserManagementScreen` | `users:manage` |

---

## 17. Important Uncertainties & Verification Notes

1. **QC Inspection Operational Flow:**
   - `QcController` and `qc_records` schema exist on backend with Pass, Hold, Defect states. However, neither Web nor Mobile currently has an active QC screen. Exact shopfloor inspection trigger (whether between every execution step or only at final inspection) requires product confirmation before mobile implementation.
2. **Direct Outward Creation API:**
   - Inward lot outwarding is currently only exposed through batch Excel import (`POST /outward/import-lots`). Product team must confirm whether mobile should allow manual on-the-spot dispatch via a new single-lot API or by sending single-item batch payloads.
3. **Rework & Lab Formulation on Mobile:**
   - Backend has rich support for lab trial steps and rework requests. Whether operators should formulate recipes directly on tablets or keep that desktop-bound will be determined in Phase 5/7.

---

## 18. Phase 0 Definition of Done & Boundary Statement

* ✅ Backend structure, NestJS modules, DTOs, controllers, and services fully inspected.
* ✅ Database schema, sequences, 33+ tables, foreign keys, and constraints verified against source code.
* ✅ Web application routes, pages, sidebar hierarchy, auth, and Excel import configs fully inspected.
* ✅ Flutter application, Riverpod providers, Dio network clients, and GoRouter routing inspected.
* ✅ 52 system permissions and 5 baseline roles mapped across all three tiers.
* ✅ Traceability lineage from Customer to Outward audited with database constraints.
* ✅ Web → Backend → Flutter capability matrix created.
* ✅ Backend gap register and terminology audit documented.
* ✅ Unified mobile information architecture and route migration proposed.
* ✅ Working tree verified: **0 application code files modified**.

### **HARD STOP**
> **Phase 0 is COMPLETE.**  
> **No Phase 1 implementation has been started.**  
> **Awaiting explicit user review and approval before proceeding to Phase 1.**
