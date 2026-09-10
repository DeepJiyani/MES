# MES Product Architecture — Mobile Inward Workflow Specification

**Document Version:** 1.0  
**Status:** Approved Architectural Specification (Pre-Implementation Baseline)  
**Applicability:** Mobile Application (`Flutter-app`), Web Application (`web`), Backend API (`backend`)  
**Target Roles:** `GATE_CLERK` (Primary Operator), `MILL_MASTER` (Oversight & Management)  

---

## 1. Executive Summary & Business Lifecycle

In a textile wet-processing and dyeing job-work mill, manufacturing does not originate in software planning; it originates physically at the factory gate when third-party customer trucks arrive carrying grey fabric rolls (takas).

The foundational MES product lifecycle is:

```
┌─────────────────┐
│     INWARD      │  Physical goods arrival at gate; challan verification,
│  (GATE_CLERK)   │  piece/roll counting, weight/meter capture, barcode tagging.
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│    PLANNING     │  Shade splitting, recipe matching (Lab Trial approval),
│   (PLANNER)     │  program creation, and visual Kanban machine allocation.
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  PRODUCTION /   │  Machine operators execute dynamic step routes
│   PROCESSING    │  (Scouring, Bleaching, Dyeing, Stenter, Finishing).
│   (OPERATOR)    │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│    COMPLETED    │  Final inspection, quality control (QC Pass / Rework),
│  (QC / MASTER)  │  yield calculation, roll reconciliation.
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│     OUTWARD     │  Commercial outward challan, job-work billing,
│ (DISPATCH/BILL) │  truck dispatch, customer delivery.
└─────────────────┘
```

**Inward is a mandatory first-class workflow.** Without accurate inward recording, the mill cannot maintain inventory integrity, cannot prevent roll mix-ups, cannot trace defective fabric back to the weaver, and cannot prevent unauthorized processing of non-inwarded goods.

---

## 2. Role Definitions & Responsibilities

### 2.1 GATE_CLERK (Operational Inward Role)
The `GATE_CLERK` is the physical operator situated at the mill entry gate / grey inspection dock.

* **Core Responsibilities:**
  1. Inspect physical delivery challans accompanying arriving vehicles.
  2. Select or quick-register the arriving **Customer** and **Weaver**.
  3. Select the declared **Fabric Quality** (and color/shade if applicable).
  4. Count incoming physical rolls (**Takas**) and verify against the driver's challan.
  5. Measure or record gross/tare/net weight and total received meters.
  6. Generate unique digital lot identities and individual roll barcodes (`ROLL-${lot_id}-${piece_number}`).
  7. Search, verify, and inspect past inward records and lot availability at the gate.
* **Operational Boundary:**
  - `GATE_CLERK` does **not** allocate programs to machines (restricted to `PRODUCTION_PLANNER`).
  - `GATE_CLERK` does **not** execute shop-floor process steps (restricted to `MACHINE_OPERATOR`).
  - `GATE_CLERK` does **not** approve recipes or override QC quarantines (restricted to `MILL_MASTER`).

### 2.2 MILL_MASTER (Oversight & Management)
The `MILL_MASTER` (Mill Owner / General Manager) oversees entire plant operations.

* **Inward Responsibilities:**
  1. High-level real-time visibility into daily gate arrivals, total received meters, and incoming tonnage.
  2. Monitoring pending unassigned grey stock waiting for lab recipes or production planning.
  3. Editing inward lot metadata when customer paperwork is amended or disputes arise.
  4. Authorizing multi-shade splits and lot cancellations/deletions where necessary.
  5. Full drill-down access from any downstream production program or outward bill back to the originating inward lot.

### 2.3 Other Roles Boundary
* **MACHINE_OPERATOR:** Strictly **no inward functionality**. Operators work exclusively on workstation queues, step execution, parameters, and breakdown reporting.
* **PRODUCTION_PLANNER:** Has **read-only access** to inward lots and available rolls (`GET /inward-lots`, `GET /inward-lots/:id/available-rolls`) to consume fabric for program creation. Cannot create or alter inward records.
* **LAB_ASSISTANT:** Has **read-only access** to inward sample and lot data (`GET /inward-lots`) to identify fabric quality, customer, and weaver when developing lab trial recipes. Cannot create inward records.

---

## 3. End-to-End Digital Traceability Chain

The architecture strictly maintains the unalterable digital thread across the manufacturing lifecycle:

```
  Customer / Order Reference (Challan #, Voucher #, Customer Lot #)
                 │
                 ▼
     Inward Receipt (inward_lots: parent receipt INW-YYYYMMDD-XXXX)
                 │
                 ▼
            Lot / Pieces
      ├── inward_lots: child/standalone lot (LOT-YYYYMMDD-XXXX)
      ├── inward_pieces: physical rolls (ROLL-LOT-XXXX-1, 2, 3...)
      └── shade_splits: color allocations (shade_split_pieces)
                 │
                 ▼
        Production Program (programs.lot_id -> inward_lots.id)
      └── program_rolls: assigned piece IDs (program_rolls.piece_id)
                 │
                 ▼
      Production Execution (executions: machine_id, step_id, operator)
      └── parameters, speed, temperature, chemical dosing, yield %
                 │
                 ▼
        Completed Material (programs.status = 'COMPLETED')
      └── QC inspection results, yield meters, scrap/shrinkage
                 │
                 ▼
  Outward Dispatch & Billing (lot_outward_transactions & outward)
      └── outward_takas, outward_meters, outward challan, job-work billing
```

Every physical fabric roll exiting the mill via Outward is 100% traceable back through its exact machine run, its dyeing recipe, its allocated program, its individual roll barcode, and the gate inward receipt.

---

## 4. Role-Aware Navigation Architecture

To preserve ergonomic usability and prevent cluttered interfaces, **navigation is role-aware and never uniformly forced onto all roles.**

```
                        ┌───────────────────────────────────┐
                        │      Role-Aware Navigation        │
                        └─────────────────┬─────────────────┘
                                          │
                  ┌───────────────────────┴───────────────────────┐
                  ▼                                               ▼
      ┌───────────────────────┐                       ┌───────────────────────┐
      │      MILL_MASTER      │                       │      GATE_CLERK       │
      │  Persistent 6-Item    │                       │  Persistent 5-Item    │
      │      Bottom Nav       │                       │      Bottom Nav       │
      └───────────┬───────────┘                       └───────────┬───────────┘
                  │                                               │
      ┌───────────┴───────────┐                       ┌───────────┴───────────┐
      │ 1. Home               │                       │ 1. Home               │
      │ 2. Production         │                       │ 2. Inward (New Entry) │
      │ 3. Machines           │                       │ 3. Lots / Receipts    │
      │ 4. Alerts             │                       │ 4. History            │
      │ 5. History            │                       │ 5. More               │
      │ 6. More               │                       └───────────────────────┘
      └───────────┬───────────┘
                  │
                  │ (Inward access via contextual entry points)
                  ├─► Home Dashboard Inward KPI Card & Action
                  ├─► "More" Menu -> Inward & Lots Management
                  └─► Production Program -> Tapping Lot ID
```

### 4.1 GATE_CLERK Mobile Navigation Shell (5 Destinations)
1. **Home (`/home`):** Daily gate dashboard, today's arrival KPIs (takas, meters, active challans), recent receipts feed, and prominent "New Inward" action.
2. **Inward (`/inward/new`):** Direct touch-optimized form to register arriving fabric lots, count rolls, and record measurements.
3. **Lots / Receipts (`/inward-lots`):** Searchable, filterable catalogue of all inward receipts, child lots, unassigned inventory, and individual roll pieces.
4. **History (`/inward/history`):** Chronological gate movement log showing completed inwards, dispatched rolls, and receipt timestamps.
5. **More (`/more`):** Operator profile, quick master lookups (Customers, Weavers), offline sync queue, app settings, and sign-out.

### 4.2 MILL_MASTER Inward Access Design
The established 6-destination bottom navigation for `MILL_MASTER` (**Home, Production, Machines, Alerts, History, More**) is strictly preserved. Inward is **not** injected into the bottom bar; instead, `MILL_MASTER` accesses Inward through:
* **Dashboard KPI Widget (Home):** "Today's Inward: X Lots / Y Meters" with a 1-tap "View Inward" button.
* **More Screen Row:** Prominent "Inward & Grey Inventory" tile under the Management group leading to `/inward-lots`.
* **Program Deep Links:** Tapping any Lot badge or Lot ID on Program Details or Production Cards navigates directly to `/inward-lots/:id`.
* **History Linkage:** Outward records link directly back to the origin Inward Lot.

---

## 5. Mobile Inward Screen Specification

```
Mobile Inward Screen Hierarchy:
  Inward Home (/inward or /home for GATE_CLERK)
    ├── New Inward Form (/inward/new)
    │     ├── Quick Customer Create Dialog
    │     └── Quick Weaver Create Dialog
    ├── Inward Detail Screen (/inward-lots/:id)
    │     ├── Roll Pieces Tab (Barcode & Measurement Editor)
    │     ├── Multi-Shade Split Tab
    │     └── Traceability Tab (Linked Programs & Outward)
    └── Lot Detail / Traceability View (/lots/:id)
```

---

### Screen 1: Inward Home

| Attribute | Specification |
|:---|:---|
| **Route Path** | `/inward` (or `/home` when logged in as `GATE_CLERK`) |
| **Purpose** | Central gate operational hub. Displays today's arrival metrics, recent inward receipts, and provides instantaneous access to record new incoming material. |
| **Target Roles** | `GATE_CLERK` (Primary), `MILL_MASTER` (Oversight) |
| **Entry Points** | Bottom Navigation tab 1 (`Home`) or tab 3 (`Lots`) for Gate Clerk; "Inward" card from Mill Master Home/More. |
| **Information Displayed** | • **Header:** Current date, gate location, active operator name.<br>• **KPI Summary Cards:** Today's Takas (rolls count), Today's Received Meters, Active Receipts Count.<br>• **Search & Filter Bar:** Live debounce search (Challan #, Lot #, Customer name); filter chips (All, Material Transfer, Sample).<br>• **Recent Receipts Feed:** Card list showing Receipt Code (`INW-...` / `LOT-...`), Customer Name, Fabric Quality, Takas Count, Total Meters, Arrival Timestamp, Status badge (`RECEIVED`, `SPLIT`, `IN_PROCESS`). |
| **Actions** | • Tap **"New Inward"** Floating Action Button (FAB) or Header CTA.<br>• Tap any Receipt Card to open **Inward Detail** (`/inward-lots/:id`).<br>• Pull-to-refresh to fetch latest arrivals.<br>• Filter by shipment type (`MATERIAL_TRANSFER` vs `SAMPLE`). |
| **Existing API Source** | `GET /inward-lots?page=1&pageSize=20&type=MATERIAL_TRANSFER` (Returns paginated lots with customer, weaver, and quality joins). |
| **Missing API / Gaps** | Aggregated Daily KPI endpoint (e.g. `GET /inward-lots/metrics/today`). Currently client must compute from list. |
| **Empty State** | Illustration of an empty dock with text: *"No inward receipts recorded today"*. Primary button: *"Record First Inward"*. |
| **Loading State** | Shimmer skeleton cards for the 3 top KPI boxes and 4 receipt list placeholders. |
| **Error State** | Material error card: *"Unable to load inward activity. Check network connection."* with a *"Retry"* button. |
| **Realtime Requirements** | Socket.IO event `INWARD_CREATED` on `/planning` namespace to automatically prepend new receipts without manual refresh. |
| **Navigation Back/Forward** | Root tab destination. Forward: Pushes `/inward/new` or `/inward-lots/:id`. |
| **Layout (Mobile)** | Single-column scrollable layout. Sticky search/filter header. High-contrast cards with 48dp minimum touch targets. FAB at bottom-right. |

---

### Screen 2: New Inward (Material Entry)

| Attribute | Specification |
|:---|:---|
| **Route Path** | `/inward/new` |
| **Purpose** | Fast, error-resistant shop-floor entry form for registering incoming physical shipments at the factory gate. |
| **Target Roles** | `GATE_CLERK`, `MILL_MASTER` |
| **Entry Points** | "New Inward" button on Inward Home, FAB on Lots list, or Quick Action on Mill Master Dashboard. |
| **Information Captured** | 1. **Inward Type:** Segmented switch (`MATERIAL_TRANSFER` [default] \| `SAMPLE`).<br>2. **Customer:** Searchable dropdown / bottom sheet modal (`customer_id`, required).<br>3. **Weaver / Source:** Optional searchable dropdown (`weaver_id`).<br>4. **Fabric Quality:** Searchable dropdown (`quality_id`, required for material transfer).<br>5. **Delivery Challan #:** Text input (`challan_number`, e.g. "DC-9842").<br>6. **Customer Lot #:** Optional text input (`lot_number`). If empty, backend autogenerates `LOT-YYYYMMDD-XXXX`.<br>7. **Voucher Reference:** Optional text input (`voucher_number`).<br>8. **Roll Count (Takas):** Integer number stepper / keypad (`received_takas`, min 1, required).<br>9. **Total Meters:** Decimal input (`total_received_meters`, required for material transfer).<br>10. **Received Weight (KGs):** Decimal input (`received_kg`, optional for material transfer, required for sample).<br>11. **Calculated GLM:** Auto-computed display: `(Received KG * 1000) / Total Meters`.<br>12. **Remarks / Notes:** Optional text area (`remarks`). |
| **Actions** | • **Submit Inward:** Calls `POST /inward-lots`. Automatically creates whole physical roll records (`inward_pieces`) and inventory movement.<br>• **Quick Add Customer:** Opens mini-dialog to create new customer (`POST /customers`) if not found in master.<br>• **Quick Add Weaver:** Opens mini-dialog to create new weaver (`POST /weavers`).<br>• **Cancel / Reset:** Discards draft with confirmation dialog. |
| **Existing API Source** | • `POST /inward-lots` (`CreateInwardLotDto`)<br>• `GET /customers?all=true`<br>• `GET /weavers?all=true`<br>• `GET /qualities?all=true`<br>• `POST /customers`<br>• `POST /weavers` |
| **Missing API / Gaps** | • `transporter_name` / `vehicle_number` / `driver_phone` (**BACKEND GAP / TO VERIFY**).<br>• `gate_pass_number` (**BACKEND GAP / TO VERIFY**).<br>• Photo capture attachment for physical paper challan (**BACKEND GAP / TO VERIFY**). |
| **Empty State** | Form initializes with `inward_type = MATERIAL_TRANSFER`, `received_takas = 1`, and current timestamp. |
| **Loading State** | Submission button shows spinner; form inputs disabled to prevent duplicate creation. |
| **Error State** | Clear inline validation errors (e.g. *"Customer is required"*, *"Total meters must be a positive number"*). Global snackbar on server error. |
| **Realtime Requirements** | Broadcasts `INWARD_CREATED` event upon successful creation. |
| **Navigation Back/Forward** | Modal / stack push. On success, replaces route with `/inward-lots/:id` (Inward Detail of the newly created lot). Back button returns to Inward Home. |
| **Layout (Mobile)** | Multi-card structured form (Card 1: Party & Material, Card 2: Challan & Reference, Card 3: Metrics & Roll Count, Card 4: Remarks). Persistent bottom bar with "Complete Inward" button. |

---

### Screen 3: Inward Detail

| Attribute | Specification |
|:---|:---|
| **Route Path** | `/inward-lots/:id` |
| **Purpose** | Comprehensive inspection of an inward lot, its physical roll pieces, barcode generation, shade splits, and downstream allocation state. |
| **Target Roles** | `GATE_CLERK`, `MILL_MASTER`, `PRODUCTION_PLANNER`, `LAB_ASSISTANT` |
| **Entry Points** | Inward Home list card, New Inward completion, Program Details lot link, Lots list card. |
| **Information Displayed** | • **Header Badge:** System Lot ID (`LOT-...`), Customer Lot #, Status (`RECEIVED`, `SPLIT`, `IN_PROCESS`, `COMPLETED`), Outward Status (`AVAILABLE`, `PARTIAL_OUTWARD`, `FULLY_OUTWARD`).<br>• **Metadata Grid:** Customer name, Weaver, Quality, Challan #, Inward date, Received by.<br>• **Metrics Banner:** Takas count, Total Meters, Consumed Meters, Remaining Unassigned Meters, Total KG, GLM.<br>• **Roll Pieces Table/List:** Each roll sequence (Piece #1, #2...), generated barcode (`ROLL-LOT-xxx-1`), measured length, weight, and program allocation status.<br>• **Shade Splits Section:** Configured shade splits (if multi-shade), target color, allocated meters, remaining meters.<br>• **Traceability Section:** Linked Production Programs (if created), current process steps, and linked Outward challans. |
| **Actions** | • **Add / Edit Pieces:** Edit individual roll measurements via `POST /inward-lots/:id/pieces/batch` or `PUT /inward-lots/:id/pieces/:pieceId`.<br>• **Create Shade Split:** For `MILL_MASTER` or authorized `GATE_CLERK` via `POST /inward-lots/:id/shade-splits`.<br>• **Edit Lot Metadata:** For `MILL_MASTER` via `PATCH /inward-lots/:id`.<br>• **Delete Lot:** For `MILL_MASTER` via `DELETE /inward-lots/:id` (only if lot is unallocated and has 0 active programs). |
| **Existing API Source** | `GET /inward-lots/:id` (Returns full lot entity enriched with child lots, pieces, shade splits, program roll allocations, and outward transactions). |
| **Missing API / Gaps** | • Bluetooth / thermal printer command generation for roll barcode stickers (**BACKEND GAP / TO VERIFY**).<br>• Explicit "Confirm / Lock Inward" transition endpoint (**BACKEND GAP / TO VERIFY**). |
| **Empty State** | If lot ID does not exist: 404 screen with *"Inward Lot Not Found"* and a *"Back to Inward"* button. |
| **Loading State** | Fullscreen shimmer matching tabbed layout. |
| **Error State** | Screen error banner with retry option. |
| **Realtime Requirements** | Listens for `PROGRAM_CREATED` and `PROCESS_COMPLETED` to dynamically refresh remaining unassigned meters. |
| **Navigation Back/Forward** | Stack screen with AppBar back button. Tapping a linked Program ID navigates to `/programs/:id`. |
| **Layout (Mobile)** | Tabbed layout: Tab 1 (`Overview & Metrics`), Tab 2 (`Rolls & Barcodes`), Tab 3 (`Shade Splits & Programs`). |

---

### Screen 4: Lot Detail & Traceability Entry Point

| Attribute | Specification |
|:---|:---|
| **Route Path** | `/lots/:id` (or `/inward-lots/:id#traceability`) |
| **Purpose** | Universal traceability view for any lot or roll barcode, detailing its entire historical journey through the mill. |
| **Target Roles** | All authenticated roles (`MILL_MASTER`, `GATE_CLERK`, `PRODUCTION_PLANNER`, `LAB_ASSISTANT`, `MACHINE_OPERATOR` [read-only]) |
| **Entry Points** | • Tapping "Lot Source" link on Program Details screen.<br>• Tapping lot badge on Machine Execution screen.<br>• Scanning a roll barcode via mobile camera scanner.<br>• Inward Detail screen traceability tab. |
| **Information Displayed** | Chronological visual stepper representing the digital chain:<br>1. **Gate Arrival:** Inward date, Challan #, Customer, Quality, Received Takas/Meters.<br>2. **Roll Piece Breakdown:** Specific piece number, length, tare/gross weight.<br>3. **Lab / Recipe Binding:** Matched recipe ID, color code, target shade.<br>4. **Production Program:** Program ID, expected date, assigned rolls.<br>5. **Machine Executions:** Sequential steps (Scouring -> Dyeing -> Finishing) with machine name, operator name, actual parameters, and completed timestamp.<br>6. **QC & Outward Status:** Inspection outcome, outward challan #, dispatched meters. |
| **Actions** | • Scan another roll barcode.<br>• Deep-link to Program Details (`/programs/:id`).<br>• Deep-link to Inward Receipt (`/inward-lots/:id`). |
| **Existing API Source** | `GET /inward-lots/:id`, `GET /programs?lot_id=:id`, `GET /inward-lots/:id/pieces`. |
| **Missing API / Gaps** | Single-call unified lineage endpoint (e.g. `GET /traceability/lot/:id`). Currently requires client-side coordination across inward, programs, and execution APIs. |
| **Empty State** | *"This lot has not yet been allocated to any production programs. Material is available in grey inventory."* |
| **Loading State** | Stepper timeline skeleton loader. |
| **Error State** | Standard retryable error card. |
| **Realtime Requirements** | Stepper updates in real-time as execution steps complete on the shop floor. |
| **Navigation Back/Forward** | Standard push navigation with back button returning to calling screen. |
| **Layout (Mobile)** | Clean vertical timeline stepper with status indicator nodes, metadata pills, and collapsible step cards. |

---

## 6. Web Inward Information Architecture

The web application provides high-throughput administrative control, bulk imports, and printing:

```
Web Sidebar: "Materials & Inventory"
  ├── Inward Lots (/inward)
  │     ├── Comprehensive Table: Search by Customer, Weaver, Quality, Challan, Lot #
  │     ├── Filters: Date Range, Status (RECEIVED, SPLIT, ASSIGNED), Outward Status
  │     ├── Actions: "New Inward", "Import Excel", "Export Report"
  │     └── Inward Lot Detail (/inward/[id])
  │           ├── Two-column Lot Header & KPI Summary
  │           ├── Roll / Piece Management DataGrid (Inline weight/meter editing)
  │           ├── Multi-Shade Split Creator & Roll Allocation Matrix
  │           └── Print Documents: Inward Challan & Barcode Stickers (PDF)
  ├── Inward Samples (/inward/sample)
  │     ├── Dedicated Sample Inward Table (/inward/sample)
  │     ├── New Sample Inward Form (/inward/sample/new)
  │     └── Sample Detail & Lab Trial Linkage (/inward/sample/[id])
  └── Bulk Import (/inward/import)
        ├── Drag-and-drop Excel upload (.xlsx / .csv)
        ├── Authoritative client & server validation against Master Data
        └── Preview, error correction grid, and transactional batch commit
```

---

## 7. Backend API Validation & Gap Analysis

### 7.1 Existing Backend Inward Capabilities (Verified from Source Code)
The NestJS backend already contains a fully developed `InwardModule`:

| Endpoint | Method | Allowed Roles | Backend Handler & DTO |
|:---|:---:|:---|:---|
| `/inward-lots` | `POST` | `MILL_MASTER`, `GATE_CLERK` | `createLot(CreateInwardLotDto)`: Creates parent/child lot, auto-generates sequential `lot_id` (`LOT-YYYYMMDD-XXXX`), auto-creates `inward_pieces` for each taka, creates transactional inventory movement (`RECEIPT`), and records audit log. |
| `/inward-lots/bulk` | `POST` | `MILL_MASTER`, `GATE_CLERK` | `createMultipleLots(CreateMultipleInwardLotsDto)`: Grouped multi-lot creation. |
| `/inward-lots/import` | `POST` | `MILL_MASTER`, `GATE_CLERK` | `importExcelLots(ImportExcelLotsDto)`: Validates and imports rows grouped by challan number. |
| `/inward-lots` | `GET` | `MILL_MASTER`, `GATE_CLERK`, `LAB_ASSISTANT`, `PRODUCTION_PLANNER` | `findAllLots(InwardQueryDto)`: Robust filtering by `type`, `customer_id`, `weaver_id`, `quality_id`, `status`, `outward_status`, live text search, and pagination. |
| `/inward-lots/:id` | `GET` | `MILL_MASTER`, `GATE_CLERK`, `LAB_ASSISTANT`, `PRODUCTION_PLANNER` | `findOneLot(id)`: Deeply enriched object returning parent/child lots, pieces, shade splits, active program roll allocations, and outward transactions. |
| `/inward-lots/:id/available-rolls` | `GET` | `MILL_MASTER`, `GATE_CLERK`, `LAB_ASSISTANT`, `PRODUCTION_PLANNER` | `getAvailableRolls(id)`: Returns only unallocated rolls. |
| `/inward-lots/:id/pieces` | `POST` | `MILL_MASTER`, `GATE_CLERK` | `addPiece(CreateInwardPieceDto)`: Adds single physical roll. |
| `/inward-lots/:id/pieces/batch` | `POST` | `MILL_MASTER`, `GATE_CLERK` | `savePiecesBatch(SavePiecesBatchDto)`: Bulk adds/updates pieces. |
| `/inward-lots/:id/pieces/:pieceId` | `PUT` | `MILL_MASTER`, `GATE_CLERK` | `updatePiece(UpdateInwardPieceDto)`: Updates individual roll length/weight. |
| `/inward-lots/:id/pieces/:pieceId` | `DELETE` | `MILL_MASTER`, `GATE_CLERK` | `deletePiece`: Deletes roll piece. |
| `/inward-lots/:id/pieces` | `GET` | `MILL_MASTER`, `GATE_CLERK`, `PRODUCTION_PLANNER` | `findPiecesForLot(id)`: Lists all pieces for a lot. |
| `/inward-lots/:id/shade-splits` | `POST` | `MILL_MASTER`, `GATE_CLERK` | `createShadeSplit(CreateShadeSplitDto)`: Splits lot into shades. |
| `/inward-lots/:id/shade-splits/:splitId` | `PUT` | `MILL_MASTER`, `GATE_CLERK` | `updateShadeSplit`: Updates shade allocation. |
| `/inward-lots/:id/shade-splits/:splitId` | `DELETE` | `MILL_MASTER`, `GATE_CLERK` | `deleteShadeSplit`: Removes shade split. |
| `/inward-lots/:id/shade-splits` | `GET` | `MILL_MASTER`, `GATE_CLERK`, `LAB_ASSISTANT`, `PRODUCTION_PLANNER` | `findShadeSplitsForLot(id)`: Lists shade splits. |
| `/inward-lots/:id` | `PATCH` | `MILL_MASTER`, `GATE_CLERK` | `updateLot(UpdateInwardLotDto)`: Updates lot remarks, challan, etc. |
| `/inward-lots/:id` | `DELETE` | `MILL_MASTER`, `GATE_CLERK` | `removeLot`: Deletes unassigned lot and rolls. |

### 7.2 Backend Gaps & Verification Items (To Address Before Inward Implementation)

> [!WARNING]
> The following gaps were discovered during backend source inspection and must be addressed during the Inward Implementation Phase.

1. **Permission Mapping Mismatch in `RolesGuard` vs `seed.ts`:**
   - In `seed.ts`, `GATE_CLERK` is seeded with permissions: `['masters:read', 'masters:create', 'inwarding:read', 'inwarding:create', 'lab:read', 'billing:read']`.
   - In `roles.guard.ts` (lines 73–85), updating a lot (`PATCH /inward-lots/:id`) requires permission `inward:update`. Because `GATE_CLERK` has neither `inward:update` nor `inwarding:update`, calling `PATCH /inward-lots/:id` will throw a `403 Forbidden` for `GATE_CLERK`.
   - In `roles.guard.ts` (line 73), creating shade splits checks `['inward:shade_split', 'inward:create']`. It checks `inward:create`, whereas `seed.ts` gives `inwarding:create`.
   - *Fix Needed:* Harmonize permission strings (`inwarding:*` vs `inward:*`) in `roles.guard.ts` and ensure `inward:update` is granted to `GATE_CLERK`.

2. **Absence of Dedicated `orders` Master Table:**
   - Currently, order reference is captured only as text strings (`challan_number`, `voucher_number`, `lot_number`) directly on `inward_lots`.
   - There is no relational `orders` or `purchase_orders` table. If the business requires linking inward to an official pre-existing Sales Order / Purchase Order, a new entity or verification is required.

3. **No Inward Status Lifecycle Endpoints:**
   - Inward lots default immediately to status `'RECEIVED'`.
   - There is no two-step workflow (e.g., `DRAFT` -> `CONFIRMED` / `LOCKED`). Once created, a lot is immediately available for program allocation. If gate supervisors require an explicit sign-off step before fabric can be scheduled on machines, a `POST /inward-lots/:id/confirm` endpoint must be added.

4. **Missing Transport / Gate Logistics Fields:**
   - The database table `inward_lots` currently lacks columns for `transporter_name`, `vehicle_number`, `driver_name`, `driver_phone`, and `gate_pass_number`.
   - If the gate clerk must record vehicle numbers, these columns must be added via a Drizzle migration.

5. **Barcode Thermal Printing & Scanning API:**
   - While `inward_pieces.barcode` generates format `ROLL-${lot_id}-${piece_number}`, there is no endpoint delivering CPCL / ESC-POS / ZPL printer commands for mobile Bluetooth barcode sticker printing at the gate.

6. **Unified Lineage / Traceability Endpoint:**
   - There is currently no single endpoint returning the complete timeline from Inward -> Lab -> Program -> Executions -> Outward in one unified graph. The mobile app must currently query multiple endpoints.

---

## 8. UX State Specifications

Every mobile Inward screen must implement three distinct UX states:

### 8.1 Loading State
- Never display a blank white or dark screen.
- Screen must render a high-fidelity **Shimmer Skeleton** matching the layout of the target screen:
  - Header metric cards shimmer with light pulsing grey blocks.
  - Receipt lists render 4–5 skeleton cards with simulated title, subtitle, and badge shapes.
  - Buttons and form fields are disabled during background operations.

### 8.2 Empty State
- Rendered when an API query returns an empty list (`data.length === 0`).
- Must feature:
  1. A clear, themed vector illustration or icon (`PackageCheck`, `SearchX`, or `Inbox`).
  2. Descriptive primary title (e.g., *"No Inward Receipts Today"*).
  3. Actionable subtitle (e.g., *"Tap below to record the first shipment arriving at the gate."*).
  4. Primary call-to-action button (e.g., `[ + Record New Inward ]`).

### 8.3 Error State
- Triggered on HTTP 4xx, 5xx, or network timeout (`DioException`).
- All technical database/SQL errors and raw stack traces must be sanitized through `AppException`.
- Rendered as an in-place retryable card or full-screen error widget:
  1. Warning/error icon with red or amber accent.
  2. User-friendly error message (e.g., *"Could not connect to factory server. Please check Wi-Fi."*).
  3. Prominent `[ Tap to Retry ]` button that re-executes the failed Riverpod provider query.

---

## 9. Real-Time & Concurrency Architecture

The factory operates in real time with multiple concurrent actors:

```
[ Gate Clerk (Mobile) ] ──(POST /inward-lots)──► [ NestJS Backend ]
                                                        │
                                                        ├─► PostgreSQL (Persist Lot, Rolls, RECEIPT)
                                                        │
                                                        └─► WebSocket Broadcast (/planning)
                                                                 │
                  ┌──────────────────────────────────────────────┴──────────────────────────────┐
                  ▼                                                                             ▼
    [ Mill Master Mobile Dashboard ]                                              [ Production Planner Web ]
     State invalidated -> Auto-refresh                                             Kanban Unassigned Queue
     Today's Inward Takas & Meters updated                                         New Lot instantly available
```

### WebSocket Events
- **`INWARD_CREATED`:** Broadcast on the `/planning` namespace when an inward lot is committed. All connected clients (Mill Master dashboard, Planner Kanban) invalidate their inward/stock caches.
- **`LOT_ALLOCATED`:** Broadcast when a Production Planner assigns rolls to a Program. Inward Detail screens update their `remaining_unassigned_meters` and roll allocation badges in real time.
- **`OUTWARD_RECORDED`:** Broadcast when fabric is dispatched. Transitions `outward_status` on Inward Detail from `AVAILABLE` to `PARTIAL_OUTWARD` or `FULLY_OUTWARD`.

---

## 10. Recommended Implementation Phase

Based on dependencies in the MES product architecture:

* **Prerequisites:** Inward depends directly on Master Data (`Customers`, `Weavers`, `Qualities`).
* **Downstream Dependents:** Production Planning (`Programs`) and Shop-Floor Execution (`Executions`) cannot run without inwarded lots and pieces.
* **Recommendation:**
  Implement the Mobile Inward Workflow as **Phase 2B (Mobile Inward & Gate Receiving)** immediately after the Phase 2 Master Data & Security milestone, or as the initial milestone of **Phase 3 (Inwarding & Recipe Engine)**.
  
Under no circumstances should Production Planning or Machine Execution proceed into production without the Inward workflow in place, as physical fabric lots are the required input for all shop-floor operations.
