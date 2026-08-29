# Mill Master MES - Development Roadmap

With **Phase 1 (Project Foundation)** complete, we have a rock-solid base. The following roadmap breaks down the rest of our development journey into logical, verifiable phases. 

We will follow the **"MVP / First Production Slice"** strategy outlined in your blueprint: we won't build every single isolated screen at once. Instead, we will build a continuous, working chain of production so you can see a piece of fabric flow through the entire system as soon as possible.

---

## 🟢 Phase 1: Project Foundation (COMPLETED)
- ✅ Monorepo structure (NestJS & Next.js).
- ✅ Dockerized PostgreSQL and Redis.
- ✅ Drizzle ORM mapping all 33 tables.
- ✅ Security, Auth, and Health check scaffolds.

---

## 🟡 Phase 2: Security & Master Data (NEXT)
*Goal: Secure the app and allow the business to input their core configurations.*
- **Authentication:** Implement real Login, JWT generation, and enforce the exact Role-Based Access Control (RBAC) matrix across the backend and frontend.
- **Master Data CRUD:** Build the APIs and Web UI forms to manage:
  - `Customers`, `Weavers`, `Qualities`, `Colors`
  - `Machines`, `Processes`, `Chemicals`, `Users`
- **Deliverable:** A secure web portal where HR/Admin can log in and set up the factory's master data.

---

## 🔵 Phase 3: Inwarding & Recipe Engine
*Goal: Bring physical fabric into the digital system and define how it should be processed.*
- **Grey Goods Inwarding:** Create APIs/UI for Material Transfers & Samples. Implement logic for multi-shade disaggregation and piece-level (roll) tracking.
- **Lab Trials:** Build the workflow for Lab Assistants to define target colors, process sequences, and chemical dosing.
- **Recipe Approval:** Implement the Mill Master approval workflow to convert Lab Trials into permanent Recipes.
- **Deliverable:** A system that can log incoming fabric, split it by color, and assign an approved dyeing recipe.

---

## 🟣 Phase 4: Production Planning & Kanban (The Heart of the MES)
*Goal: Turn inventory into actionable work and schedule it on machines.*
- **Program Creation:** Automatically generate `Programs` and `Program Steps` when a shade is allocated to an approved recipe.
- **Kanban Engine:** Build the drag-and-drop Visual Kanban board.
- **Concurrency & WebSockets:** Implement strict PostgreSQL locking (so two planners don't double-book a machine) and broadcast real-time WebSocket events to update the Kanban board for all users instantly.
- **Deliverable:** The Production Planner can drag programs onto available machines in real-time.

---

## 🟠 Phase 5: Shop-Floor Execution & Exceptions
*Goal: Allow machine operators to execute work and handle reality (defects, breakdowns).*
- **Execution:** Build the "Start Step" and "Complete Step" logic (recording actual speed, temperature, input/output meters).
- **Quality Control:** Implement the QC inspector flow (Pass, Hold, Defect).
- **Rework & Breakdowns:** Build the logic to handle machine breakdowns (rerouting) and rework requests (re-dyeing).
- **Deliverable:** The core manufacturing loop is fully digital. 

---

## 🟤 Phase 6: Commercial, Billing & HR
*Goal: Track the money.*
- **Outward Dispatch:** Final inspection and generation of outward bills (dispatched meters * job-work rate + margin).
- **HR & Payroll:** Track daily employee attendance and calculate monthly payroll deductions.
- **P&L Dashboard:** Aggregate Outward Margin vs. HR Cost to display the Net Operating Profit.
- **Deliverable:** The Mill Master can view real-time profitability and dispatch goods to customers.

---

## ⚪ Phase 7: Flutter Mobile Execution
*Goal: Bring the system to the shop floor via tablets.*
- **API Connection:** Since the NestJS API enforces all business rules, the Flutter app simply needs to connect to the existing endpoints.
- **Touch UI:** Build large, low-literacy operator screens for Step Start/Complete and Chemical Requests.
- **Deliverable:** Operators use tablets on the floor instead of desktop computers.
