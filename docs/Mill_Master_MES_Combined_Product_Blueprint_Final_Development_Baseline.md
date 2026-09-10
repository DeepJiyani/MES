# **MILL MASTER MES** 

## **Combined Product Requirements, Architecture & Implementation Blueprint** 

Textile Wet-Processing & Dyeing Job-Work Mill Web + Flutter + NestJS + PostgreSQL + Redis 

#### **FINAL COMBINED WORKING DOCUMENT** 

_Purpose: Consolidate the requirements from the supplied Mindmap of Mill Master.pdf and Product Tech Doc.pdf together with all architecture, platform, database, real-time, multi-user, security, and implementation decisions discussed in the conversation._ 

|**Document attribute**|**Value**|
|---|---|
|Product|Mill Master — TextileWet-Processing /DyeingMES|
|Primaryusers|Multiple users from the same mill/companyworkingconcurrently|
|Client applications|Next.jsweb application + Flutterapplication|
|Backend|NestJS+ TypeScript|
|Primary database|PostgreSQL|
|Real-time / cache / coordination|Redis+ WebSocket through NestJS|
|Architecture|Modular monolith initially|
|Database authority|PostgreSQL is the source oftruth|
|APIauthority|NestJSis the only application layerallowed to accessPostgreSQL/Redis|
|Status|Planning baseline — implementation should begin only after<br>architecture/domain/API review|



## **1. Executive Summary** 

Mill Master is an enterprise Manufacturing Execution System (MES) designed for textile wet-processing and dyeing job-work mills. The central business problem is that production is not a fixed assembly line: fabric behavior, customer requirements, weaver characteristics, quality, shade, recipe, machine capability, breakdowns, QC outcomes, and partial processing can all change the route. 

The product therefore needs to maintain a continuous digital chain from grey-goods inwarding through shade splitting, program creation, lab trial/recipe approval, dynamic process routing, machine allocation, shop-floor execution, QC/rework, final inspection, outward dispatch, billing, HR/payroll, and executive P&L. 

The final architecture agreed during the discussion is a shared multi-user system: all web and Flutter clients communicate with the NestJS backend. NestJS is the central business-logic and security layer and is the only application component that directly accesses PostgreSQL or Redis. PostgreSQL is the authoritative source of business truth; Redis is used for cache, locks, queues, presence/temporary state, and real-time event distribution. 

_Source basis: Product Tech Doc, pages 1–21; Mindmap of Mill Master, page 1. Architecture and technology choices in this document are the combined implementation recommendations agreed during the conversation._ 

## **2. Source Requirements and Product Intent** 

### **2.1 Business context** 

- The mill is a high-mix job shop rather than a fixed-sequence manufacturing line. 

- Grey goods arrive from third-party customers/traders/garment manufacturers and can have different fiber blends, density, weight, width, oil/sizing content and finished-fabric requirements. 

- Process routes vary by fabric origin, denier/construction, weaving characteristics, thermal memory and target shade. 

- The software must reduce out-of-sequence processing, unverified chemical usage, untracked rework, unmonitored staff overhead and lack of batch-level profitability visibility. 

- The system is intended to be manual-entry and operator-friendly rather than requiring direct machine/PLC automation in the initial scope. 

### **2.2 Core product promise** 

- One traceable digital identity for each inward lot and its pieces/shade splits/programs. 

- A recipe engine based on Customer + Weaver + Quality + Color. 

- Dynamic, step-by-step production routing rather than hard-coded universal sequences. 

- Visual Kanban scheduling of programs to suitable machines. 

- Low-literacy shop-floor execution using icons, colors, large actions and minimal text. 

- Controlled QC hold/rework and machine breakdown workflows. 

- Commercial outward billing, owner margin visibility, HR/payroll and executive P&L. 

- Real-time visibility across concurrent web and mobile users. 

## **3. Product Scope** 

**<mark># Module Scope</mark>** 

|1|Master Data|Customers, Weavers, Fabric Qualities, Colors/Shades, Machines, Process Masters,<br>Chemicals, Users/Roles and systemsettings.|
|---|---|---|
|2|Grey Goods Inwarding|Material Transfer/Sample, voucher capture, customer/weaver/quality binding, shade<br>disaggregation, piece capture and tagging.|
|3|Lab Trial & Recipe|Lab Process IDs, process definition, color density, chemicals, temperature targets,<br>approvaland permanentRecipeIDs.|
|4|Program Management|Shade-level programs, expected completion date, partial processing/split lots,<br>recipe attachment and status.|
|5|Production Planning|Pending Machine Allotment queue and visual Kanban allocation to suitable<br>machines.|
|6|Shop-Floor Execution|Step start/complete, actual temperature/speed/parameters, chemical requests,<br>problem reporting.|
|7|QC & Rework|Hold/defect, damaged meterage, off-shade/re-dye, quarantine release and rework<br>approval.|
|8|Machine Breakdown|Breakdown logging, process pause, recipe redefine and Kanban rerouting to<br>backupmachine.|
|9|Outward &Billing|Final inspection, dispatch, job-work rate/amount, owner marginand billingrecords.|
|10|HR&Payroll|Employees,roles, attendance, salary profiles andmonthly payroll.|
|11|P&L&Management|Outwardmarginaggregation,HRcost and executivenet operating profit.|
|12|Audit & Notifications|Recommended platform layer for traceability, real-time events, alerts and security<br>auditing.|



## **4. User Roles and Responsibilities** 

|**Role**|**Responsibilities**|
|---|---|
|Gate Clerk / Inwarding|Create/read inward records and masters as permitted; capture material transfers<br>and samples.|
|Lab Assistant|Create/edit lab trials; define process, color density, chemical and temperature<br>requirements;read operationalcontext.|
|Mill Master / Owner|Full control; approve recipes; override quarantines; manage settings; view/operate<br>allareas.|
|Production Planner|View operational data; full access to visual Kanban scheduling; allocate programs<br>tomachines.|
|Machine Operator|View assigned execution; start/complete steps; record parameters; request<br>chemicals;report problems/breakdowns.|
|QC Manager|Inspect, hold/defect, record damage, trigger re-dye/rework and manage QC<br>releaseworkflow.|
|Store Keeper|Receive/act on chemical requisitions; exact store/inventory scope should be<br>finalized during detailed design.|
|Dispatch/Billing Clerk|Finaloutward, billing and commercial margin workflow.|
|HR/Payroll Admin|Employeerecords, attendance, payrollandHR reporting.|
|Management /Read-only|Dashboards,reports andP&Las configured.|



_The source RBAC matrix explicitly covers Gate Clerk, Lab Assistant, Mill Master, Production Planner, Machine Operator, Dispatch/Billing and HR Admin. QC and Store Keeper are described in the functional modules and should be included in the final RBAC model._ 

## **5. Web vs Flutter Product Strategy** 

The agreed product strategy is NOT to build two separate products. The web application is the complete administrative/office application. Flutter is a focused execution client containing only the workflows that benefit from mobile/tablet touch interaction. 

**<mark>Area Web App</mark>** 

**<mark>Flutter App</mark>** 

|Authentication/ profile|Yes|Yes|
|---|---|---|
|Masterdata|Full|Limited/read-onlywhere useful|
|Inwarding|Full|Primary for GATE_CLERK (first-class mobile workflow); oversight & deep links for MILL_MASTER (See MES_Product_Architecture_Inward_Workflow_Specification.md)|
|Lab trial/recipe|Full|Usuallyno /limitedreview|
|Recipe approval|Full|Optionalapprovalonlyifbusinessrequiresit|
|Program management|Full|Read/operational view|
|Kanbanplanning|Fulldrag-and-drop|Optional viewonly|
|Machine execution|Optional|Primary|
|QC execution|Full|Primary touch workflow|
|Breakdown reporting|Full|Primary|
|Chemical request|Full|Primary quickaction|
|Outward / billing|Primary|Not primary|
|HR/ payroll|Primary|Not primary|
|P&L/management|Primary|Optionaldashboard|



Principle: every business rule lives in NestJS. The web and Flutter clients are presentation/input layers, not independent business systems. 

## **6. Recommended Technology Stack** 

|**Layer**|**Technology**|**Reason**|
|---|---|---|
|Web|Next.js + TypeScript|Laptop/desktop-first enterprise application; tables, forms,<br>Kanban, dashboards, admin workflows.<br>|
|Mobile/Tablet|Flutter + Dart|Touch-first operator/QC application; large controls and<br>low-literacyvisual workflows.|
|Backend|NestJS + TypeScript|Central API, authentication, RBAC, validation, business<br>rules,transactions,WebSocketgateway.|
|Primary DB|PostgreSQL|Relational source of truth, transactions, constraints,<br>history,reporting.|
|Cache/coordination|Redis|Caching, distributed locks, queues, pub/sub/event<br>distribution, presence/temporary state.|
|ORM/data layer|Prisma or Drizzle|Final selection during technical setup; migrations and<br>type-safe DB access.|
|API|REST initially|Commands,reads, CRUDandreporting endpoints.|
|Real-time|WebSocket via NestJS|Live Kanban, machine status, process events, QC<br>events andnotifications.|
|Object/file storage|S3-compatible storage|Documents, reports, attachments, photos if later<br>required.|
|Deployment|Windows<br>development/testing; Linux<br>production deployment|Docker/managed containers or equivalent; exact<br>cloud/provider TBD.|
|Observability|Structured logs + metrics + error<br>tracking|Production monitoring; exact provider TBD.|



## **7. Final System Architecture** 

```
                         ┌──────────────────────┐
                         │      Next.js Web      │
                         │                      │
                         │ Planner / Lab        │
                         │ Mill Master          │
                         │ Billing / HR         │
                         │ Management           │
```



<!-- Start of picture text -->
                         └──────────┬───────────┘<br>                                    │<br>                              HTTPS / REST<br>                                    │<br>                                    ▼<br>                         ┌──────────────────────┐<br>                         │    NestJS Backend    │<br>                         │                      │<br>                         │ Auth / RBAC          │<br>                         │ Validation           │<br>                         │ Business Logic       │<br>                         │ Transactions         │<br>                         │ Domain Modules       │<br>                         │ WebSocket Gateway    │<br>                         └───────┬───────┬──────┘<br>                                 │       │<br>                         ┌───────┘       └────────┐<br>                         ▼                        ▼<br>                  ┌──────────────┐          ┌──────────────┐<br>                  │ PostgreSQL   │          │    Redis     │<br>                  │ SOURCE       │          │ Cache        │<br>                  │ OF TRUTH     │          │ Pub/Sub      │<br>                  │ Transactions │          │ Locks        │<br>                  │ History      │          │ Queues       │<br>                  │ Reports      │          │ Presence     │<br>                  └──────────────┘          └──────────────┘<br>                                 ▲<br>                                 │<br>                         HTTPS / REST<br>                         + WebSocket<br>                                 │<br>                  ┌──────────────┴─────────────┐<br>                  │       Flutter App          │<br>                  │                            │<br>                  │ Operators / QC             │<br>                  │ Machine execution          │<br>                  │ Breakdown / quick actions  │<br>                  └────────────────────────────┘<br><!-- End of picture text -->

Critical rule: Flutter and Next.js NEVER connect directly to PostgreSQL or Redis. Only NestJS accesses infrastructure. This ensures authentication, authorization, validation, business rules, concurrency controls and auditing cannot be bypassed. 

### **7.1 Modular monolith decision** 

- Start with one NestJS deployment/codebase but strict domain modules. 

- Do not begin with microservices; they add operational and consistency complexity before the product needs them. 

- Keep module boundaries strong enough that a future high-load domain can be extracted if required. 

- Use shared infrastructure modules only for cross-cutting concerns such as auth, logging, database, cache, notifications and audit. 

## **8. Multi-User and Real-Time Architecture** 

The mill will have multiple concurrent users from the same company. The system must therefore support simultaneous web and Flutter sessions without stale screens or conflicting production actions. 

### **8.1 REST vs WebSocket** 

|**Mechanism**|**Use for**|**Examples**|
|---|---|---|
|REST/HTTPS|Commands and data retrieval|Login, create inward, approve recipe, start step,<br>complete step, QC action,reports.|
|WebSocket|Live notifications/state changes|Machine allocated, process completed, QC hold,<br>breakdown,Kanban movement.|
|PostgreSQL|Authoritative persistence|Programs, allocations, inventory, recipes, execution<br>logs, QC,billing.|
|Redis|Fast/shared temporary coordination|Cache,locks, queues, pub/sub, presence.|



### **8.2 Authoritative update sequence** 

```
USER ACTION
    ↓
Client (Web / Flutter)
    ↓
REST API
    ↓
NestJS authentication + RBAC
    ↓
Input validation
    ↓
Business-rule validation
    ↓
PostgreSQL transaction
    ↓
COMMIT SUCCESS
    ↓
Publish domain event
    ↓
Redis/event distribution when needed
    ↓
NestJS WebSocket gateway
    ↓
Relevant Web / Flutter clients
    ↓
UI refresh/update
```

Do not make the UI or WebSocket the source of truth. A real-time event is a notification that committed state changed; clients should be able to re-fetch authoritative state after reconnect. 

### **8.3 Event rooms/channels** 

- planning — Kanban and planning changes. 

- lab — trial/recipe changes. 

- qc — holds, releases and inspection events. 

- management — high-level production/exception notifications. 

- machine:<machineId> — machine-specific execution events. 

- user:<userId> — private notifications. 

- role:<role> — role-specific notifications when required. 

## **9. Concurrency, Transactions and Data Integrity** 

Production operations must be designed as atomic commands. Two users must never be able to produce an invalid state merely because they clicked at the same time. 

1. Authenticate the user. 

2. Verify RBAC permission. 

3. Load the current entity state. 

4. Validate the requested state transition. 

5. Check machine/process/quantity/business constraints. 

6. Start a PostgreSQL transaction. 

7. Lock or otherwise protect the records affected by the command. 

8. Write all related changes atomically. 

9. Write the audit record/domain event data. 

10. Commit. 

11. Only after successful commit, publish the real-time event. 

12. Return the committed state/result to the client. 

### **9.1 Example: machine allocation race** 

```
Planner A ─┐
           ├──> NestJS ──> PostgreSQL transaction ──> machine allocation
Planner B ─┘
```

```
Only one valid allocation can win.
```

```
The other request must receive a controlled conflict response,
not silently overwrite the first allocation.
```

### **9.2 Idempotency** 

- Critical commands such as Start Step, Complete Step, QC Hold, QC Release and Outward should be idempotent or protected by command IDs. 

- A repeated network request must not create duplicate execution records or duplicate billing. 

- Flutter should retain a client command/request identifier for retryable operations. 

- The backend should return the already-committed result when it receives a duplicate command ID. 

## **10. Database Strategy** 

PostgreSQL is the selected primary database. The product is fundamentally relational: customers, weavers, qualities, lots, pieces, programs, recipes, process steps, machines, execution records, QC, outward, billing, employees and attendance are connected by business relationships. 

### **10.1 Database principles** 

- PostgreSQL is the source of truth. 

- Use foreign keys and database constraints for critical relationships. 

- Use transactions for multi-record business operations. 

- Use explicit status/state transitions rather than uncontrolled free-text statuses. 

- Use revisioning for recipes and other historical master data where needed. 

- Use JSONB selectively for flexible process definitions; do not make the entire domain documentoriented. 

- Do not duplicate business truth in Redis. 

- Every important production action should be auditable. 

### **10.2 Core entities** 

|**Entity**|**Purpose**|
|---|---|
|Customer|Customeraccount, company/billing details, tax identifier.|
|Weaver|Third-partyweavingmill/source;loomtype, clusterandfabric behavior notes.|
|Fabric Quality|Substrate/fabric quality definition.|
|Color/Shade|Target shade/color identifiers.|
|Workstation Machine|Physical machine, class,min/maxcapacity,Kanbanposition, operationalstatus.|
|Process Master|Standard process/unit operation, required machine class, objective and operator<br>icon.|
|Chemical Master|Chemical definitions and display metadata; exact inventory behavior to be<br>finalized.|
|Lab Process Trial|Temporary trial with Customer + Weaver + Quality + Color context,<br>process/chemical/temperature data and approvalstatus.|
|Recipe|Approved permanent recipe, linked to Customer + Weaver + Quality + Color and<br>revision.|
|RecipeRevision|Version history of recipe/process changes.|
|Grey Inward Lot|Material Transfer or Sample, voucher/sample ID, customer/weaver/quality and<br>quantity.|
|GreyInwardPiece|Individual roll/piece gross/tare/netweight andlength.|
|Shade Split|Breakdownofan inwardlot/voucher into shade quantities.|
|Program|Production program tied to a shade allocation, recipe and expected completion<br>date.|
|Program Process Step|Concrete execution instance for each route step.|
|MachineAllocation|Planner's allocationofa programstep to amachine.|
|Execution Log|Actualstart/end, operator, parameters, quantities and process observations.|
|QCInspection|Inspectionoutcome, defects,hold/release andreworkdecision.|
|Rework/RecipeRedefinition|Controlled correctiveworkflow.|
|Machine Breakdown|Failure event, pause,impact and rerouting.|
|Chemical Requisition|Operator/storerequest andfulfillment status.|
|OutwardBill/Dispatch|Finishedmeters, billingrate/amount and dispatch information.|
|MarginConfiguration|Owner-configuredmarginpercentage.|
|Employee|Staff identity,role and salary profile.|
|Attendance|Daily present/half-day/absent record.|
|Payroll|Monthly compensationcalculation.|
|AuditEvent|Who/what/when/old state/newstate/metadata.|
|Notification/Event|Application-level real-timenotification recordwhere persistenceisrequired.|



## **11. Source Schema Baseline vs Production Schema** 

## **Recommendation** 

The Product Tech Doc provides an explicit baseline schema, including Customer_Master, Weaver_Master, Workstation_Machine_Master, Recipe_Master, Lab_Process_Trial, Grey_Inward_Lot/Grey_Inward_Piece, Program_Master, Outward_Billing_Margin and Employee_HR_Payroll/Attendance_Log. 

- The final implementation should not blindly copy the PDF tables. 

- The PDF is the functional specification baseline; the production schema should normalize repeated/transactional concepts where appropriate. 

- For example, process_flow_json may remain useful for flexible recipe content, but executed process steps should be stored as queryable records so that scheduling, execution, auditing and reporting are reliable. 

- Likewise, inward lots, shade splits and pieces should have clear parent-child relationships rather than a single oversized record. 

_This is an implementation recommendation from the discussion, not a change to the business requirements in the source document._ 

## **12. Detailed Business Workflows** 

### **12.1 Inwarding workflow** 

13. Gate Clerk selects Material Transfer or Sample. 

14. Enter voucher number for Material Transfer or Sample ID for Sample. 

15. Select Customer. 

16. Select Weaver. 

17. Select Fabric Quality. 

18. Enter total received meters and piece/roll information. 

19. For multi-shade material, split the parent inward into shade line-items. 

20. For each piece, record piece number, gross weight, tare weight, net weight and measured length. 

21. Generate Lot ID or Sample ID and printable/barcode tag. 

22. Maintain remaining unassigned inventory. 

Source requirement: the inward module explicitly supports Material Transfer/Sample, Customer + Weaver + Quality binding, multi-shade disaggregation and piece-level quantity verification. Detailed mobile screen specifications, role-aware navigation shells for GATE_CLERK, and gap analyses are documented in [MES_Product_Architecture_Inward_Workflow_Specification.md](./MES_Product_Architecture_Inward_Workflow_Specification.md). 

### **12.2 Recipe lookup / lab trial workflow** 

23. Program creation requests a recipe for Customer + Weaver + Quality + Color. 

24. Search approved Recipe Master. 

25. If found, attach Recipe ID to the program. 

26. If not found, create Lab_Process_ID. 

27. Lab Assistant defines process sequence. 

28. Define target color density/optical parameters. 

29. Define chemicals and dosing descriptions per step. 

30. Define temperature, ramp and dwell requirements. 

31. Send trial to Mill Master. 

32. Mill Master approves/rejects. 

33. On approval, create permanent Recipe ID and revision. 

34. Attach the approved recipe to the active program. 

### **12.3 Program creation and partial processing** 

35. Each shade line-item becomes its own Program ID. 

36. Attach recipe and expected completion date. 

37. If only part of a shade is to be processed, create a split/partial processing allocation. 

38. Active quantity moves into the production program while the remaining quantity stays available under the parent inward inventory. 

### **12.4 Kanban scheduling** 

39. Program enters Pending Machine Allotment for its current process. 

40. Planner sees eligible machines. 

41. Planner drags the program card into a compatible machine column. 

42. Backend validates process/machine compatibility, capacity and current availability. 

43. Machine allocation is committed. 

44. Relevant users receive a real-time update. 

45. Operator executes the step. 

46. On completion, if another route step remains, the program returns to Pending Machine Allotment. 

47. After the final step, the program proceeds to final inspection and outward. 

### **12.5 Shop-floor execution** 

- Green: Start Step / Step Complete. 

- Yellow: Request Chemical Store. 

- Red: Stop / Report Problem. 

- Use iconographic chemical identification aligned with physical store containers where appropriate. 

- Use large numeric keypad/input controls for actual temperature and machine speed. 

- Keep text minimal and show current process, target parameters, actual parameters and required action clearly. 

### **12.6 QC hold and rework** 

48. QC inspector flags the batch as HOLD/DEFECT. 

49. Program becomes visibly locked across relevant workstations. 

50. For physical damage, record damaged meterage and update sound/scrap quantities. 

51. For color defects, trigger manual lab re-dye request. 

52. Lab creates a strip-and-re-dye or corrective recipe revision under the active lab/process context. 

53. Mill Master approval is required to release a quarantined lot, with the approved rework recipe attached. 

54. Release/continue only after the required approval. 

### **12.7 Machine breakdown** 

55. Operator selects Report Breakdown. 

56. Select failure category/icon. 

57. Pause affected process and record breakdown. 

58. If process conditions require correction, allow authorized Lab Assistant/Mill Master to redefine recipe/corrective steps. 

59. Planner sees failed machine as unavailable/red. 

60. Planner reroutes program to an eligible backup machine. 

61. Resume from the controlled process state. 

### **12.8 Outward / billing / margin** 

62. After final process and inspection, dispatch user prepares outward. 

63. Enter dispatched meters. 

64. Enter agreed job-work rate per meter or total job-work amount. 

65. Apply configured owner margin percentage. 

66. Calculate margin amount. 

67. Generate outward/billing record. 

#### 68. Make the result visible to management/P&L. 

Source example: ₹100,000 job-work billing at 8% configured margin produces ₹8,000 margin. 

### **12.9 HR / payroll / P&L** 

69. Maintain employee and role records. 

70. Capture daily attendance: present, half-day or absent. 

71. Calculate monthly compensation based on salary profile and attendance. 

72. Aggregate outward margin earnings for the selected period. 

73. Deduct HR cost. 

74. Display net operating profit. 

Source formula: Gross Job-Work Earnings = sum of outward bill total × owner margin %; Total HR Cost = sum of monthly base salary × attendance ratio; Net Operating Profit = Gross Job-Work Earnings − Total HR Cost. 

## **13. State Machines** 

### **13.1 Program state** 

```
PENDING_ALLOTMENT
       │
       ▼
ALLOCATED
       │
       ▼
IN_PROGRESS
       │
       ├──> QC_HOLD
       │       │
       │       └──> RELEASED / REWORK
       │
       ├──> BREAKDOWN
       │       │
       │       └──> REROUTED / RESUMED
       │
       ▼
STEP_COMPLETED
       │
       ├── more route steps ──> PENDING_ALLOTMENT
       │
       └── final step ───────> FINAL_INSPECTION
                                      │
                                      ▼
                                   OUTWARD
                                      │
                                      ▼
                                     DONE
```

### **13.2 Recipe state** 

```
LAB_TRIAL
   ├── PENDING
```

```
   ├── APPROVED ──> RECIPE_REVISION_CREATED
```

```
   └── REJECTED
```

```
RECIPE_REVISION
   ├── DRAFT
   ├── ACTIVE
   └── SUPERSEDED
```

_Exact statuses should be finalized during domain modeling. The source explicitly specifies PENDING/APPROVED/REJECTED for Lab_Process_Trial and PENDING_ALLOTMENT/IN_PROGRESS/DONE for Program_Master._ 

## **14. API Design Principles** 

- REST endpoints should represent business operations, not merely database CRUD. 

- Examples: POST /programs/:id/allocate-machine, POST /executions/:id/start, POST /executions/:id/complete, POST /qc/:id/hold, POST /breakdowns, POST /outward. 

- Every command validates authentication, role, entity state and business rules. 

- Use DTOs and strict request validation in NestJS. 

- Return authoritative committed state after mutations. 

- Use consistent error codes for validation, authorization, not-found and concurrency conflicts. 

- Version public APIs from the beginning (for example /api/v1). 

- Never expose database IDs/structure unnecessarily to clients; use stable business identifiers where appropriate. 

## **15. Real-Time Event Contract** 

|**Event**|**Audience**|**Meaning**|
|---|---|---|
|PROGRAM_CREATED|Planning|Newprogrambecomesvisible.|
|PROGRAM_MACHINE_ALLOCATED|Planning+ Machine|Programassigned tomachine.|
|PROCESS_STARTED|Machine+ Planning|Operatorstarted step.|
|PROCESS_COMPLETED|Planning + Machine +<br>Management|Step completed; next route state created.|
|PROGRAM_READY_FOR_NEXT_STEP|Planning|Program returned to pending allotment.|
|QC_HOLD|QC+ Planning+ Machine|Lot/processlocked.|
|QC_RELEASED|QC+ Planning+ Machine|Lotreleased.|
|BREAKDOWN_REPORTED|Machine + Planning +<br>Management|Machine failure recorded.|
|PROGRAM_REROUTED|Planning+ Machine|Program moved to backupmachine.|
|CHEMICAL_REQUESTED|Store+ Machine|Operator requested chemical.|
|RECIPE_SUBMITTED|Lab+ Mill Master|Trialawaiting approval.|
|RECIPE_APPROVED|Lab+ Planning|Recipe promoted/attached.|
|OUTWARD_COMPLETED|Billing+ Management|Dispatch and margin updated.|



## **16. Flutter Offline / Reconnect Strategy** 

The shop floor may experience Wi-Fi/device interruptions. Flutter should therefore treat WebSocket as a live synchronization channel, not as the only data mechanism. 

- Maintain a connection state indicator. 

- Reconnect automatically after WebSocket loss. 

- After reconnect, fetch current server state rather than trying to reconstruct everything from missed events. 

- Use local temporary state only for UX and retry support. 

- Use idempotent command IDs for critical mutations. 

- Do not allow stale offline state to overwrite newer server state. 

- If a command was already committed before a network failure, retrying the same command should return the original result rather than duplicate the action. 

## **17. Security Architecture** 

- HTTPS/TLS for all client-server communication. 

- Authentication at NestJS. 

- Role-based access control at endpoint and business-operation level. 

- Never expose PostgreSQL or Redis directly to web/mobile clients. 

- Database credentials remain server-side. 

- Validate every request server-side even if clients validate locally. 

- Audit privileged actions: recipe approval, QC release, recipe redefinition, machine rerouting, billing changes, payroll changes and administrative configuration. 

- Use least-privilege database credentials. 

- Keep secrets outside source control. 

- Use environment-specific configuration. 

- Back up PostgreSQL and regularly test restoration. 

- Protect WebSocket connections with the same authentication model as REST. 

- Limit event subscriptions to authorized users/rooms. 

## **18. Recommended Backend Code Structure** 

```
backend/
```

- `├── src/` 

- `│   ├── main.ts` 

- `│   ├── app.module.ts` 

- `│   ├── common/` 

- `│   │   ├── guards/` 

- `│   │   ├── interceptors/` 

- `│   │   ├── filters/` 

- `│   │   ├── decorators/` 

- `│   │   ├── pipes/` 

- `│   │   ├── constants/` 

- `│   │   └── utils/` 

- `│   ├── auth/` 

- `│   ├── users/` 

- `│   ├── customers/` 

- `│   ├── weavers/` 

- `│   ├── qualities/` 

- `│   ├── colors/` 

- `│   ├── machines/` 

- `│   ├── processes/` 

- `│   ├── chemicals/` 

- `│   ├── inward/` 

- `│   ├── inventory/` 

```
│   ├── lab/
│   ├── recipes/
│   ├── programs/
│   ├── planning/
│   ├── execution/
│   ├── qc/
│   ├── rework/
│   ├── breakdowns/
│   ├── store/
│   ├── outward/
│   ├── billing/
│   ├── hr/
│   ├── payroll/
│   ├── reports/
│   ├── notifications/
│   └── audit/
├── prisma/ (or drizzle)/
│   ├── schema/
│   └── migrations/
└── test/
```

Each domain module should own its controllers, DTOs, services/use-cases, domain rules and repository/data-access logic. Avoid a giant shared service that knows every business rule. 

## **19. Recommended Web Code Structure** 

```
web/
├── app/
│   ├── (auth)/
│   ├── dashboard/
│   ├── masters/
│   ├── inward/
│   ├── lab/
│   ├── recipes/
│   ├── programs/
│   ├── planning/
│   ├── execution/
│   ├── qc/
│   ├── outward/
│   ├── billing/
│   ├── hr/
│   ├── reports/
│   └── settings/
├── components/
│   ├── ui/
│   ├── forms/
│   ├── tables/
│   ├── kanban/
│   └── dashboards/
├── features/
├── lib/
│   ├── api/
│   ├── auth/
│   ├── websocket/
│   └── validation/
└── types/
```

## **20. Recommended Flutter Structure** 

```
flutter_app/
├── lib/
│   ├── core/
│   │   ├── network/
│   │   ├── auth/
```

- `│   │   ├── websocket/` 

- `│   │   ├── storage/` 

```
│   │   ├── error/
```

```
│   │   └── theme/
│   ├── features/
```

```
│   │   ├── login/
│   │   ├── home/
│   │   ├── machine/
│   │   ├── execution/
```

```
│   │   ├── qc/
│   │   ├── breakdown/
```

```
│   │   ├── chemicals/
```

```
│   │   └── notifications/
```

```
│   └── main.dart
```

```
└── test/
```

- Flutter should be optimized for quick touch interaction, not for reproducing the entire web UI. 

- Use large action targets, clear status colors, icons and minimal text. 

- Keep network/realtime synchronization in core infrastructure. 

- Keep feature-specific state isolated. 

## **21. Kanban Design** 

The Kanban board is one of the core product screens. Workstations are represented as interactive columns. A program card moves through pending allocation, machine execution, completion and the next process. 

- Columns correspond to physical machines/workstations or defined machine bays. 

- Each program card should show Program ID, customer, shade, quantity, current process, expected completion date, priority and status. 

- Only compatible machines should accept a program. 

- Capacity limits must be validated by the backend. 

- Unavailable/broken machines must be visibly marked and reject new allocations. 

- Drag-and-drop is a UI interaction; the backend remains authoritative. 

- After a successful allocation, all relevant screens receive the event. 

- After step completion, the card automatically returns to the pending queue for the next required process. 

## **22. Low-Literacy Operator UX** 

- Green = start/complete. 

- Yellow = request chemical/store. 

- Red = stop/problem/breakdown. 

- Use familiar visual icons for process/chemical categories. 

- Use large numeric input controls. 

- Show target vs actual temperature/speed clearly. 

- Avoid long forms and paragraphs. 

- Show only actions available to the current operator at the current state. 

- Do not rely on color alone; pair colors with icons/text for accessibility. 

- Confirm destructive/irreversible operations. 

## **23. Reporting and Dashboards** 

|**Dashboard**|**Key information**|
|---|---|
|Production dashboard|Programs by status, current machine, process, expected completion, delays and<br>exceptions.|
|Kanban|Machine occupancyandprogramqueue.|
|Recipe dashboard|Pending trials, approvedrecipes,revisions andrecipelookuphistory.|
|QC dashboard|Holds, defects,re-dye/reworkandrelease status.|
|Machine dashboard|Operational/breakdownstatus and utilization.|
|Inventory dashboard|Grey quantity, shade allocations, processed/remainingmeters.|
|Outward dashboard|Dispatches, billing andmargin.|
|HRdashboard|Attendance, payrolland staffcost.|
|P&Ldashboard|Outwardmarginearnings,HRcost andnet operating profit.|



## **24. Auditability and Traceability** 

The product should be able to answer, for any important production lot: 

- Where did this fabric come from? 

- Which customer, weaver and quality does it belong to? 

- Which shade/program was created? 

- Which recipe/revision was used? 

- Which process steps were required? 

- Which machine processed each step? 

- Which operator performed each step? 

- What actual parameters were recorded? 

- Was there a QC hold or defect? 

- Was there a breakdown/re-route? 

- Was the recipe changed/redefined? 

- Who approved the change? 

- What quantity was damaged/reworked/dispatched? 

- What was billed and what margin was calculated? 

This traceability chain is a key product value and should influence schema design, event design and audit logging from the beginning. 

## **25. Testing Strategy** 

- Unit tests for domain rules and calculations. 

- Integration tests for PostgreSQL transactions. 

- API tests for authentication, RBAC and validation. 

- Concurrency tests for machine allocation and process completion. 

- Idempotency tests for retried operator commands. 

- WebSocket tests for event routing and authorization. 

- Flutter reconnect/offline tests. 

- End-to-end tests for inward → recipe → program → Kanban → execution → QC → outward. 

- Regression tests for partial processing and multi-shade splits. 

- Billing/margin calculation tests. 

- Payroll/P&L calculation tests. 

- Database migration tests and restore drills. 

- Permission matrix tests to ensure one role cannot execute another role's restricted operations. 

### **26.1 Windows System Architecture** 

Windows is the primary development and initial testing environment. Linux is the planned production deployment environment. The application must therefore be designed to remain platform-independent and portable between Windows development and Linux production. 

The logical architecture remains: Next.js Web / Flutter → NestJS → PostgreSQL + Redis. The operatingsystem layer is Windows during development/testing and Linux during staging/production. 

During development, the intended setup is a Windows 10/11 development machine with Node.js, Next.js, NestJS, PostgreSQL and a Windows-compatible Redis setup. Production will use the corresponding supported runtimes/services on a Linux server. 

The local Windows machine is for development/testing. Before production, the system should be validated on a Linux staging environment. Production backups must be maintained separately from the production server. 

Exact Windows development setup, Linux distribution, service management, hosting provider and Redis deployment method can be finalized during infrastructure setup. 

### **26.2 Cross-Platform Development and Deployment Rule** 

- The product will be developed and initially tested on Windows. 

- The codebase must not depend on Windows-only filesystem paths, shell commands, services or APIs. 

- The production target is Linux, so Linux staging validation must happen before production go-live. 

- Next.js, NestJS, PostgreSQL and Redis configuration must be environment-driven so the same application code can run in both environments. 

• Use environment variables/configuration for ports, database URLs, Redis URLs, secrets, storage paths and external service endpoints. 

- Use platform-independent Node.js APIs and libraries wherever possible. 

- Use database migrations rather than manual OS-specific database setup. 

- The deployment process should be reproducible on Linux from the same source repository used for Windows development. 

- The Flutter client remains independent of the backend host OS and communicates with NestJS over HTTPS/WebSocket. 

- Recommended lifecycle: Windows development → Windows integration testing → Linux staging → Linux production. 

## **26. Deployment / Infrastructure Baseline** 

```
Internet / Mill Network
        │
        ▼
DEVELOPMENT / INITIAL TESTING
Windows Developer PC
        │
        ├── Next.js
        ├── NestJS
        ├── PostgreSQL
        └── Redis-compatible service
        │
        ▼
   Integration Testing
        │
        ▼
LINUX STAGING
        │
        ▼
LINUX PRODUCTION SERVER
        │
        ├── Next.js
        ├── NestJS
        ├── PostgreSQL
        └── Redis
        │
        ├── Web users (Windows browsers)
        └── Flutter devices (HTTPS + WebSocket)
        │
        ├───────────────┐
        ▼               ▼
   Next.js           NestJS
                        │
                ┌───────┴────────┐
                ▼                ▼
           PostgreSQL          Redis
                │
                ▼
          Backup / Recovery
```

- Clients should never have network access to the PostgreSQL/Redis ports. 

- Only the backend network/security group should access the database/cache. 

- Use TLS at the external boundary. 

- Use automated database backups and retention policies. 

- Use database migrations as part of deployment. 

- Use health checks and restart policies. 

- Keep logs structured and searchable. 

- Separate development, staging and production environments. 

## **27. Implementation Roadmap** 

|**Phase**|**Name**|**Target**|**Deliverables**|
|---|---|---|---|
|Phase 0|Architecture & Domain<br>Foundation|Before Week<br>1|Finalize domain model, schema, API contracts,<br>RBAC, state machines, event contracts, repository<br>structure and deployment baseline.|
|Phase 1|Master Setup & Core<br>Architecture|Weeks 1–4|Customer, Weaver, Quality, Machine, Process,<br>Chemical, User/RBAC, HR foundation; PostgreSQL<br>schema and backendfoundation.|
|Phase 2|Recipe Engine, Inwarding &<br>Kanban|Weeks 5–8|Material Transfer/Sample inwarding, multi-shade<br>split, piece tracking, recipe lookup/trials/approval,<br>Program Master, sequential Kanban.|
|Phase 3|Visual MES & Exception<br>Handling|Weeks 9–12|Flutter operator UX, process execution, QC locks,<br>rework, machine breakdown, recipe redefine and<br>rerouting.|
|Phase 4|Billing, HR, Payroll, P&L & Go-<br>Live|Weeks 13–16|Outward billing, margin settings, attendance/payroll,<br>executiveP&L, production hardening and go-live.|



_The 16-week four-phase structure comes from the Product Tech Doc. Phase 0 is an additional implementation recommendation from the architecture discussion._ 

## **28. MVP / First Production Slice** 

The safest first vertical slice is not every screen. Build one complete production chain: 

75. Login + role/RBAC. 

76. Customer + Weaver + Quality master. 

77. Machine + Process master. 

78. Material Transfer inward. 

79. One voucher with multiple shade splits. 

80. Piece tracking. 

81. Recipe lookup. 

82. Lab trial creation and Mill Master approval. 

83. Program creation. 

84. Kanban allocation. 

85. Flutter operator start/complete. 

86. Real-time update to planner. 

87. Next-process return to Pending Machine Allotment. 

88. QC hold/release. 

89. Final outward. 

90. Basic audit trail. 

Once this chain is stable, expand to breakdown/rework, store, billing, HR/payroll and management reporting. 

## **29. Important Design Decisions Locked During Discussion** 

**<mark>Decision Final rule</mark>** 

|Web is the main application|The web app contains all product functionality; Flutter contains only selected<br>workflows that benefitfromtouch/mobile execution.|
|---|---|
|Flutter does not access DB|Flutter communicates onlywith NestJS over HTTPS/WebSocket.|
|Next.js doesnot accessDBdirectly|Web communicates onlywith NestJS.|
|NestJS is the central brain|Authentication, RBAC, validation, business rules, transactions and event<br>generation liveinthe backend.|
|PostgreSQL is primaryDB|Relationalsource oftruth.|
|Redis is secondary infrastructure|Cache, locks, queues, pub/sub, presence/temporary state; never the source of<br>business truth.|
|Real-time via WebSocket|Use REST for commands/reads and WebSocket for committed state-change<br>notifications.|
|Post-commit eventing|Persistfirst; publish real-time event only aftersuccessfuldatabase commit.|
|Multi-userby design|Concurrent usersfromthe samemillarefirst-classrequirements.|
|Concurrency protection|Transactions, locking/state checks and idempotent commands are required for<br>criticaloperations.|
|Modular monolith first|Donot begin with microservices.|
|Low-literacy operatorUX|Large controls,icons, colors,minimaltext and simpleflows.|
|Backend authority|Clientsmustneverbypass businessruleswithdirectinfrastructure access.|



## **30. Items That Still Require Business Confirmation** 

- Exact mill-specific process catalog and route definitions. 

- Exact machine inventory, capacity rules and compatibility matrix. 

- Exact chemical master/inventory behavior and store workflow. 

- Whether barcode/QR scanning hardware will be used. 

- Whether Flutter devices are dedicated tablets/phones or shared devices. 

- Required offline capability and maximum tolerated offline period. 

- Exact notification methods: in-app, push, sound, SMS/WhatsApp/email if any. 

- Whether billing must integrate with GST/accounting software or remain standalone. 

- Whether the system will support one mill only or multiple mills/sites in the future. 

- Exact payroll rules beyond the simplified specification. 

- Exact QC defect taxonomy and rework rules. 

- Whether direct machine/PLC/IoT integration is required in a later phase. 

- Hosting/provider, domain, email and backup requirements. 

- Exact UI language(s) for shop-floor operators. 

- Final database naming conventions and API naming conventions. 

## **31. Recommended Development Rules** 

91. Do not start by building isolated screens. 

92. Model the domain and state transitions first. 

93. Every mutation must have a backend business operation. 

94. Do not duplicate business logic between Next.js and Flutter. 

95. Keep database access inside the backend. 

96. Use migrations; never manually alter production tables without a migration. 

97. Use TypeScript strict mode and strong DTO validation. 

98. Keep domain modules isolated. 

99. Write tests for every critical state transition. 

100. Treat inventory quantity changes as transactional operations. 

101. Treat machine allocation as a concurrency-sensitive operation. 

102. Treat billing/outward as financially sensitive and auditable. 

103. Treat recipe revisions as immutable historical versions once used in production. 

104. Treat QC holds/release and Mill Master overrides as auditable privileged actions. 105. Use WebSocket events as notifications, not as the source of truth. 

106. Make reconnect/retry behavior explicit. 

107. Keep Redis disposable; PostgreSQL authoritative. 108. Prefer a boring, predictable architecture over unnecessary technology. 

## **32. Final Product Architecture Summary** 

The final system is a shared, real-time textile MES for one mill/company with many concurrent users. The web application is the full business/administrative interface, while Flutter is the focused shopfloor/QC/mobile interface. Both clients communicate with the same NestJS backend. NestJS is the only component that accesses PostgreSQL and Redis. 

```
CLIENTS
  ├── Next.js Web
  └── Flutter App
          │
          ▼
     NESTJS BACKEND
  ├── Auth / RBAC
  ├── Domain Modules
  ├── Validation
  ├── Business Rules
  ├── Transactions
  ├── REST API
  ├── WebSocket Gateway
  └── Audit / Events
          │
      ┌───┴────┐
      ▼        ▼
 PostgreSQL   Redis
   truth      coordination
```

The core business loop is: Inward → Shade Split → Recipe Lookup/Lab Trial → Program → Pending Machine Allotment → Machine Execution → Next Process → QC/Rework/Breakdown as needed → Final Inspection → Outward → Billing/Margin → HR/P&L. Real-time synchronization ensures that when one authorized user commits a change, the relevant other users see the updated operational state quickly. 

## **33. Source Traceability** 

|**Source**|**Used for**|
|---|---|
|Mindmap of Mill Master.pdf, p.1|Core flow: Sample/Material Transfer, Weaver/Quality, voucher/program,<br>Lab Process, Recipe ID, Pending Machine Allotment, Kanban,<br>breakdown/redefine, outward.|
|Product Tech Doc.pdf, pp.1–4|Business context, dynamic routing, Weaver Master, machine master,<br>processmaster.|
|Product Tech Doc.pdf, pp.5–8|Inwarding, recipe engine, program/partial processing, Kanban and<br>visual MES.|
|ProductTech Doc.pdf, pp.8–10|QC/rework, breakdown/redefine, outward billing,HR/P&L.|
|ProductTech Doc.pdf, pp.11–18|Core database tables andfields.|



|ProductTech Doc.pdf, pp.19–20|RBACmatrix.|
|---|---|
|ProductTech Doc.pdf, pp.20–21|16-week roadmap and strategicvalue.|
|Conversation architecture decisions|Next.js + TypeScript, NestJS + TypeScript, Flutter + Dart, PostgreSQL,<br>Redis, modular monolith, REST + WebSocket,<br>concurrency/idempotency, central backend rule, real-time multi-user<br>strategy.|



## **34. Final Position** 

This document should be treated as the current master planning baseline for the product. It combines the supplied functional specification with the architecture decisions made during the discussion. Before implementation, the next formal artifact should be the Detailed Technical Design: domain model, ER diagram, exact PostgreSQL schema, state machines, API contract, WebSocket event contract, RBAC matrix, folder/repository structure, and phase-by-phase development tasks. 

_Important: The source PDFs define the business requirements. Technology and architecture sections marked as recommendations/decisions reflect the design discussion and should be validated against the mill's operational realities before production deployment._ 

## **35. Product Tech Doc — Exact Role-Based Access Control Matrix** 

This matrix is reproduced from the Product Tech Doc's RBAC section and is a mandatory requirement for the final system. The Product Tech Doc states that RBAC is used to maintain administrative security and data integrity. The matrix below covers the functional areas explicitly shown in the source. 

|**User Role**|**Inwarding &**<br>**Masters**|**Lab Trial &**<br>**Recipe**<br>**Entry**|**Mill Master**<br>**Approval**|**Visual**<br>**Kanban**<br>**Scheduling**|**Shop-Floor**<br>**Execution**|**Billing &**<br>**Margin**<br>**Engine**|**HR, Payroll**<br>**& P&L**<br>**Dashboard**|
|---|---|---|---|---|---|---|---|
|Gate Clerk|Create /<br>Read|Read Only|No Access|No Access|No Access|Read Only|No Access|
|Lab Assistant|Read Only|Create / Edit<br>Trial|No Access|Read Only|Read Only|No Access|No Access|
|Mill Master<br>(Owner)|Full Access|Full Access|Full Approval|Full Access|Full Access|Full Access|Full Access|
|Production<br>Planner|Read Only|Read Only|No Access|Full Access|Read Only|Read Only|No Access|
|Machine<br>Operator|No Access|Read Only|No Access|No Access|View<br>Assigned /<br>Execute / Log<br>Steps|No Access|No Access|
|Dispatch /<br>Billing|Read Only|No Access|No Access|No Access|Read Only|Create /<br>ExecuteBill|No Access|
|HR Admin|Read Only|No Access|No Access|No Access|No Access|Read Only|Manage HR<br>& Payroll|



Important source note: the Product Tech Doc also identifies QC Manager and Store Keeper as roles in its functional specifications/RBAC discussion, but the extracted RBAC matrix pages explicitly enumerate the seven roles above. Their exact cell-by-cell permissions should therefore be finalized before implementation rather than invented. 

### **35.1 RBAC Implementation Requirements** 

- Each person/user account must have an assigned role. 

- The role determines module-level and action-level permissions. 

- NestJS must enforce authorization on every protected API/business command. 

- Next.js and Flutter should hide inaccessible screens/actions for usability, but client-side restrictions are never a security boundary. 

- Mill Master approval actions must require the Mill Master permission regardless of client. 

- Machine Operator access must be restricted to assigned execution work. 

- Billing and HR/payroll actions must be isolated from production execution permissions unless explicitly granted by the role. 

- Privileged actions should create audit records containing the acting person, role, timestamp, entity, action and outcome. 

- RBAC permissions must be covered by automated authorization tests. 

### **35.2 RBAC Acceptance Tests** 

- Test every role against every functional area in the matrix. 

- Attempt protected API calls with insufficient roles and verify they are rejected by NestJS. 

- Verify UI hiding is consistent with backend permissions but does not replace them. 

- Verify Mill Master-only approval/override operations reject all other roles. 

- Verify Machine Operator can execute/log assigned work but cannot access billing, HR or unrestricted planning operations. 

- Verify HR Admin can manage HR/payroll without automatically gaining unrelated production permissions. 

## **36. Final Platform & Security Decisions** 

- Development/testing environment: Windows; production deployment environment: Linux. 

- Production is planned as a Linux-hosted deployment; Windows is the development and initial testing environment. 

- Web application: Next.js, accessed from Windows browsers/workstations. 

- Backend: NestJS running on Windows. 

- Database: PostgreSQL running on Windows. 

- Cache/realtime coordination: Redis-compatible Windows deployment. 

- Flutter remains the dedicated mobile/tablet client for shop-floor/QC workflows; it communicates only with NestJS. 

- RBAC is person-based and follows the Product Tech Doc matrix. 

- PostgreSQL remains the source of truth; Redis remains supporting infrastructure. 

- NestJS remains the central security and business-rule enforcement layer. 

## **37. Development vs Production Platform Matrix** 

|Component|Development|Staging|Production|
|---|---|---|---|
|Next.js|Windows|Linux|Linux|
|NestJS|Windows|Linux|Linux|
|PostgreSQL|Windows|Linux|Linux|
|Redis|Windows-compatible<br>setup|Linux|Linux|
|Flutter development|Windows|N/A|N/A|
|Web client users|Windows browser|Windows browser|Windows browser|



The operating system is an infrastructure concern, not a business-logic concern. The same application architecture and source repository should move from Windows development to Linux staging and production with environment-specific configuration only. 

## **38. Final Platform Decision** 

- Develop and initially test the entire product on Windows. 

- Design the application code to be cross-platform rather than Windows-specific. 

- Use Linux as the planned staging and production server environment. 

- Validate the complete system on Linux before production deployment. 

- Keep PostgreSQL as the source of truth and Redis as supporting infrastructure in both environments. 

- Keep Next.js and Flutter as clients and NestJS as the central backend in both environments. 

- Do not make any business-rule or data-model decision that depends on the development operating system. 

## **39. Database & Security Architecture** 

After reviewing the Product Tech Doc's RBAC matrix and its nine high-level database structures, the proposed implementation is a lean relational design of approximately 34 physical PostgreSQL tables. The nine source structures remain the functional baseline, while combined structures are normalized where independent history, relationships, traceability or security requires it. 

### **39.1 Database Structure** 

|Area|Count|Tables|
|---|---|---|
|Security & Audit|5|users, roles, permissions, role_permissions, audit_logs|
|Master Data|6|customers, weavers, qualities, colors, machines, processes|
|Inward & Inventory|4|inward_lots, inward_pieces, shade_splits, inventory_movements|
|Lab & Recipes|4|lab_trials, recipes, recipe_steps, recipe_chemicals|
|Production|4|programs, program_steps, process_executions, execution_pieces|
|QC & Exceptions|3|qc_records, rework_requests, machine_breakdowns|
|Chemical Store|2|chemicals, chemical_transactions|
|Outward & Billing|2|outward_bills, outward_items|
|HR & Payroll|3|employees, attendance, payroll|
|TOTAL|33|Current PostgreSQL application schema|



### **39.2 Database Design Principles** 

- PostgreSQL is the authoritative source of business data. 

- Every table must represent a real business entity, transaction/history record, relationship, or required security/audit concept. 

- Inventory uses inventory_movements as the authoritative ledger; a duplicate inventory_balances table is not required initially. 

- The initial user model assigns one primary role to each user, matching the Product Tech Doc's roleoriented RBAC matrix. 

- Individual user permission tables are not required initially; record-level restrictions are enforced by backend business rules. 

- Recipe revisions and production execution history are retained so historical processing cannot be silently changed. 

- Audit logs are mandatory for privileged and security-sensitive operations. 

### **39.3 Product Tech Doc RBAC — Architecture Application** 

The Product Tech Doc's RBAC matrix remains authoritative. Its explicit matrix covers Gate Clerk, Lab Assistant, Mill Master (Owner), Production Planner, Machine Operator, Dispatch/Billing and HR Admin. 

|Role|Inwarding &<br>Masters|Lab Trial &<br>RecipeEntry|Mill Master<br>Approval|Visual Kanban<br>Scheduling|Shop-Floor<br>Execution|Billing &<br>Margin|HR/Payroll/P&L|
|---|---|---|---|---|---|---|---|
|Gate Clerk|Create/Read|Read Only|NoAccess|NoAccess|NoAccess|Read Only|NoAccess|
|Lab Assistant|Read Only|Create/Edit<br>Trial|No Access|Read Only|Read Only|No Access|No Access|
|Mill Master<br>(Owner)|Full Access|Full Access|Full Approval|Full Access|Full Access|Full Access|Full Access|
|Production<br>Planner|Read Only|Read Only|No Access|Full Access|Read Only|Read Only|No Access|
|Machine<br>Operator|No Access|Read Only|No Access|No Access|View<br>Assigned /<br>Execute /Log|No Access|No Access|
|Dispatch /<br>Billing|Read Only|No Access|No Access|No Access|Read Only|Create /<br>ExecuteBill|No Access|
|HR Admin|Read Only|No Access|No Access|No Access|No Access|Read Only|Manage HR &<br>Payroll|



### **39.4 Security Architecture** 

- NestJS is the only normal application component allowed to access PostgreSQL and Redis. 

- Clients never receive database credentials. 

- Authentication identifies the person; role/action authorization determines what the person may do. 

- Backend authorization is mandatory even when the client hides unavailable menus/actions. 

- Record-level restrictions are enforced in backend queries; e.g. a Machine Operator can execute/log only assigned work. 

- Sensitive fields such as salary, payroll, commercial rates and margin are returned only to authorized roles. 

- Use least-privilege PostgreSQL application credentials; do not run the application as a PostgreSQL superuser. 

- Use HTTPS/WSS, secure sessions, rate limiting, encrypted backups and protected audit logs. 

- Optional PostgreSQL Row-Level Security may be used as defense in depth for selected high-value records, but never as a replacement for NestJS authorization. 

### **39.5 Data Modeling Principles** 

- Grey_Inward_Lot & Grey_Inward_Piece becomes inward_lots + inward_pieces. 

- Employee_HR_Payroll & Attendance_Log becomes employees + attendance + payroll. 

- Recipe_Master is supported by recipe_steps + recipe_chemicals for executable recipe structure. 

- Program_Master is supported by program_steps so each sequential process has its own state. 

- Machine allocation and actual execution are separate because planning and actual production are different facts. 

- QC, rework and breakdown histories remain separate because they are independent exception workflows. 

- Chemical requests/issues/receipts/adjustments use chemical_transactions instead of multiple small transaction tables. 

### **39.6 Database Design Status** 

The database design is the architecture baseline. The separate Database Schema and Data Dictionary document defines the proposed fields, relationships, indexes and security rules. It should be reviewed against the final ER diagram and mill-specific state transitions before migrations are created. 

