CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"action" varchar(128) NOT NULL,
	"entity_type" varchar(128) NOT NULL,
	"entity_id" uuid,
	"old_data" jsonb,
	"new_data" jsonb,
	"ip_address" "inet",
	"device_info" text,
	"result" varchar(32) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chemical_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chemical_id" uuid,
	"transaction_type" varchar(32) NOT NULL,
	"quantity" numeric(14, 3) NOT NULL,
	"unit" varchar(32) NOT NULL,
	"program_step_id" uuid,
	"execution_id" uuid,
	"requested_by" uuid,
	"fulfilled_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chemicals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chemical_code" varchar(32) NOT NULL,
	"chemical_name" varchar(128) NOT NULL,
	"unit" varchar(32) NOT NULL,
	"visual_icon" varchar(128),
	"color_tag" varchar(32),
	"is_active" boolean DEFAULT true,
	CONSTRAINT "chemicals_chemical_code_unique" UNIQUE("chemical_code")
);
--> statement-breakpoint
CREATE TABLE "execution_pieces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"execution_id" uuid,
	"piece_id" uuid,
	"input_length_m" numeric(14, 3),
	"output_length_m" numeric(14, 3),
	"input_weight_kg" numeric(12, 3),
	"output_weight_kg" numeric(12, 3),
	"status" varchar(32) NOT NULL,
	"scanned_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "process_executions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"program_step_id" uuid,
	"machine_id" uuid,
	"operator_id" uuid,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"actual_temperature" numeric(8, 2),
	"actual_speed" numeric(10, 3),
	"input_meters" numeric(14, 3),
	"output_meters" numeric(14, 3),
	"status" varchar(32) NOT NULL,
	"notes" text
);
--> statement-breakpoint
CREATE TABLE "attendance" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"log_date" date NOT NULL,
	"status" varchar(16) NOT NULL,
	"shift" varchar(32),
	"check_in" timestamp with time zone,
	"check_out" timestamp with time zone,
	"remarks" text
);
--> statement-breakpoint
CREATE TABLE "employees" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_code" varchar(32) NOT NULL,
	"full_name" varchar(128) NOT NULL,
	"phone" varchar(32),
	"email" varchar(255),
	"role_id" uuid,
	"monthly_base_salary" numeric(14, 2) NOT NULL,
	"joining_date" date,
	"status" varchar(32) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "employees_employee_code_unique" UNIQUE("employee_code")
);
--> statement-breakpoint
CREATE TABLE "payroll" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"payroll_month" date NOT NULL,
	"base_salary" numeric(14, 2) NOT NULL,
	"attendance_ratio" numeric(8, 5),
	"gross_salary" numeric(14, 2) NOT NULL,
	"deductions" numeric(14, 2) DEFAULT '0',
	"net_salary" numeric(14, 2) NOT NULL,
	"status" varchar(32) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inventory_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lot_id" uuid,
	"piece_id" uuid,
	"program_id" uuid,
	"movement_type" varchar(32) NOT NULL,
	"quantity_meters" numeric(14, 3),
	"quantity_kg" numeric(14, 3),
	"reference_type" varchar(64),
	"reference_id" uuid,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inward_lots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lot_id" varchar(32) NOT NULL,
	"inward_type" varchar(32) NOT NULL,
	"voucher_number" varchar(64),
	"sample_id" varchar(64),
	"customer_id" uuid,
	"weaver_id" uuid,
	"quality_id" uuid,
	"total_received_meters" numeric(14, 3) NOT NULL,
	"remaining_unassigned_meters" numeric(14, 3) NOT NULL,
	"status" varchar(32) NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inward_lots_lot_id_unique" UNIQUE("lot_id")
);
--> statement-breakpoint
CREATE TABLE "inward_pieces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lot_id" uuid,
	"piece_number" varchar(64) NOT NULL,
	"gross_weight_kg" numeric(12, 3) NOT NULL,
	"tare_weight_kg" numeric(12, 3) NOT NULL,
	"net_weight_kg" numeric(12, 3) NOT NULL,
	"measured_length_m" numeric(14, 3) NOT NULL,
	"barcode" varchar(128),
	"status" varchar(32) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"lineage_status" varchar(32) DEFAULT 'ACTIVE' NOT NULL,
	CONSTRAINT "inward_pieces_barcode_unique" UNIQUE("barcode")
);
--> statement-breakpoint
CREATE TABLE "shade_splits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lot_id" uuid,
	"color_id" uuid,
	"shade_code" varchar(64) NOT NULL,
	"allocated_meters" numeric(14, 3) NOT NULL,
	"remaining_meters" numeric(14, 3) NOT NULL,
	"status" varchar(32) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lab_trials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lab_process_id" varchar(32) NOT NULL,
	"customer_id" uuid,
	"weaver_id" uuid,
	"quality_id" uuid,
	"color_id" uuid,
	"target_color" varchar(64) NOT NULL,
	"color_density_percent" numeric(5, 2) NOT NULL,
	"lab_assistant_id" uuid,
	"status" varchar(32) NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lab_trials_lab_process_id_unique" UNIQUE("lab_process_id")
);
--> statement-breakpoint
CREATE TABLE "colors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"color_code" varchar(64) NOT NULL,
	"color_name" varchar(128) NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true,
	CONSTRAINT "colors_color_code_unique" UNIQUE("color_code")
);
--> statement-breakpoint
CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_code" varchar(32) NOT NULL,
	"company_name" varchar(128) NOT NULL,
	"billing_address" text NOT NULL,
	"tax_identifier" varchar(64),
	"phone" varchar(32),
	"email" varchar(255),
	"is_active" boolean DEFAULT true,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customers_customer_code_unique" UNIQUE("customer_code"),
	CONSTRAINT "customers_tax_identifier_unique" UNIQUE("tax_identifier")
);
--> statement-breakpoint
CREATE TABLE "machines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workstation_id" varchar(32) NOT NULL,
	"machine_name" varchar(64) NOT NULL,
	"machine_class" varchar(64) NOT NULL,
	"min_capacity_kg" numeric(10, 2) NOT NULL,
	"max_capacity_kg" numeric(10, 2) NOT NULL,
	"kanban_column_order" integer NOT NULL,
	"is_operational" boolean DEFAULT true,
	"status" varchar(32) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "machines_workstation_id_unique" UNIQUE("workstation_id")
);
--> statement-breakpoint
CREATE TABLE "processes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"process_code" varchar(32) NOT NULL,
	"process_name" varchar(128) NOT NULL,
	"required_machine_class" varchar(64) NOT NULL,
	"primary_objective" text,
	"visual_icon" varchar(128),
	"is_active" boolean DEFAULT true,
	CONSTRAINT "processes_process_code_unique" UNIQUE("process_code")
);
--> statement-breakpoint
CREATE TABLE "qualities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quality_code" varchar(32) NOT NULL,
	"quality_name" varchar(128) NOT NULL,
	"fiber_type" varchar(64),
	"construction" varchar(128),
	"width" numeric(10, 2),
	"weight_gsm" numeric(10, 2),
	"description" text,
	"is_active" boolean DEFAULT true,
	CONSTRAINT "qualities_quality_code_unique" UNIQUE("quality_code")
);
--> statement-breakpoint
CREATE TABLE "weavers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"weaver_code" varchar(32) NOT NULL,
	"weaver_name" varchar(128) NOT NULL,
	"loom_type" varchar(64) NOT NULL,
	"city_cluster" varchar(64) NOT NULL,
	"specialties" text,
	"quality_rating" numeric(4, 2),
	"notes" text,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "weavers_weaver_code_unique" UNIQUE("weaver_code")
);
--> statement-breakpoint
CREATE TABLE "outward_bills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"outward_bill_id" varchar(32) NOT NULL,
	"lot_id" uuid,
	"customer_id" uuid,
	"dispatched_meters" numeric(14, 3) NOT NULL,
	"job_work_rate" numeric(14, 2) NOT NULL,
	"total_job_work_amount" numeric(14, 2) NOT NULL,
	"configured_margin_percent" numeric(6, 3) NOT NULL,
	"calculated_margin_amount" numeric(14, 2) NOT NULL,
	"dispatch_date" date NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"billing_unit" varchar(16) NOT NULL,
	CONSTRAINT "outward_bills_outward_bill_id_unique" UNIQUE("outward_bill_id")
);
--> statement-breakpoint
CREATE TABLE "outward_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"outward_bill_id" uuid,
	"program_id" uuid,
	"quantity_meters" numeric(14, 3) NOT NULL,
	"quantity_kg" numeric(14, 3),
	"rate" numeric(14, 2) NOT NULL,
	"amount" numeric(14, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "program_steps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"program_id" uuid,
	"sequence_no" integer NOT NULL,
	"process_id" uuid,
	"recipe_revision_no" integer NOT NULL,
	"status" varchar(32) NOT NULL,
	"required_machine_class" varchar(64) NOT NULL,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "programs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"program_id" varchar(32) NOT NULL,
	"lot_id" uuid,
	"shade_split_id" uuid,
	"recipe_id" uuid,
	"assigned_shade_meters" numeric(14, 3) NOT NULL,
	"expected_completion_date" date NOT NULL,
	"status" varchar(32) NOT NULL,
	"priority" integer DEFAULT 0,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "programs_program_id_unique" UNIQUE("program_id")
);
--> statement-breakpoint
CREATE TABLE "machine_breakdowns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"machine_id" uuid,
	"program_step_id" uuid,
	"reported_by" uuid,
	"breakdown_type" varchar(64) NOT NULL,
	"description" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"status" varchar(32) NOT NULL,
	"rerouted_to_machine_id" uuid
);
--> statement-breakpoint
CREATE TABLE "qc_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"program_id" uuid,
	"process_execution_id" uuid,
	"inspector_id" uuid,
	"status" varchar(32) NOT NULL,
	"defect_type" varchar(128),
	"damaged_meters" numeric(14, 3),
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rework_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"program_id" uuid,
	"qc_record_id" uuid,
	"rework_type" varchar(64) NOT NULL,
	"reason" text NOT NULL,
	"requested_by" uuid,
	"approved_by" uuid,
	"status" varchar(32) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "recipe_chemicals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipe_step_id" uuid,
	"chemical_id" uuid,
	"dosage" numeric(12, 3) NOT NULL,
	"unit" varchar(32) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recipe_steps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipe_id" uuid,
	"revision_no" integer NOT NULL,
	"sequence_no" integer NOT NULL,
	"process_id" uuid,
	"temperature_target" numeric(8, 2),
	"ramp_rate" numeric(8, 3),
	"dwell_time" numeric(10, 2),
	"lab_trial_id" uuid
);
--> statement-breakpoint
CREATE TABLE "recipes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipe_id" varchar(32) NOT NULL,
	"customer_id" uuid,
	"weaver_id" uuid,
	"quality_id" uuid,
	"color_id" uuid,
	"revision_no" integer NOT NULL,
	"status" varchar(32) NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recipes_recipe_id_unique" UNIQUE("recipe_id")
);
--> statement-breakpoint
CREATE TABLE "permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(128) NOT NULL,
	"module" varchar(64) NOT NULL,
	"action" varchar(64) NOT NULL,
	"description" text,
	CONSTRAINT "permissions_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "role_permissions" (
	"role_id" uuid NOT NULL,
	"permission_id" uuid NOT NULL,
	CONSTRAINT "role_permissions_role_id_permission_id_unique" UNIQUE("role_id","permission_id")
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(64) NOT NULL,
	"name" varchar(128) NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "roles_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid,
	"username" varchar(64) NOT NULL,
	"email" varchar(255),
	"phone" varchar(32),
	"password_hash" text NOT NULL,
	"is_active" boolean DEFAULT true,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_employee_id_unique" UNIQUE("employee_id"),
	CONSTRAINT "users_username_unique" UNIQUE("username"),
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_phone_unique" UNIQUE("phone")
);
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chemical_transactions" ADD CONSTRAINT "chemical_transactions_chemical_id_chemicals_id_fk" FOREIGN KEY ("chemical_id") REFERENCES "public"."chemicals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chemical_transactions" ADD CONSTRAINT "chemical_transactions_program_step_id_program_steps_id_fk" FOREIGN KEY ("program_step_id") REFERENCES "public"."program_steps"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chemical_transactions" ADD CONSTRAINT "chemical_transactions_execution_id_process_executions_id_fk" FOREIGN KEY ("execution_id") REFERENCES "public"."process_executions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chemical_transactions" ADD CONSTRAINT "chemical_transactions_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chemical_transactions" ADD CONSTRAINT "chemical_transactions_fulfilled_by_users_id_fk" FOREIGN KEY ("fulfilled_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "execution_pieces" ADD CONSTRAINT "execution_pieces_execution_id_process_executions_id_fk" FOREIGN KEY ("execution_id") REFERENCES "public"."process_executions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "execution_pieces" ADD CONSTRAINT "execution_pieces_piece_id_inward_pieces_id_fk" FOREIGN KEY ("piece_id") REFERENCES "public"."inward_pieces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "process_executions" ADD CONSTRAINT "process_executions_program_step_id_program_steps_id_fk" FOREIGN KEY ("program_step_id") REFERENCES "public"."program_steps"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "process_executions" ADD CONSTRAINT "process_executions_machine_id_machines_id_fk" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "process_executions" ADD CONSTRAINT "process_executions_operator_id_users_id_fk" FOREIGN KEY ("operator_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payroll" ADD CONSTRAINT "payroll_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_lot_id_inward_lots_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."inward_lots"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_piece_id_inward_pieces_id_fk" FOREIGN KEY ("piece_id") REFERENCES "public"."inward_pieces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inward_lots" ADD CONSTRAINT "inward_lots_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inward_lots" ADD CONSTRAINT "inward_lots_weaver_id_weavers_id_fk" FOREIGN KEY ("weaver_id") REFERENCES "public"."weavers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inward_lots" ADD CONSTRAINT "inward_lots_quality_id_qualities_id_fk" FOREIGN KEY ("quality_id") REFERENCES "public"."qualities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inward_lots" ADD CONSTRAINT "inward_lots_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inward_pieces" ADD CONSTRAINT "inward_pieces_lot_id_inward_lots_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."inward_lots"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shade_splits" ADD CONSTRAINT "shade_splits_lot_id_inward_lots_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."inward_lots"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shade_splits" ADD CONSTRAINT "shade_splits_color_id_colors_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."colors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_trials" ADD CONSTRAINT "lab_trials_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_trials" ADD CONSTRAINT "lab_trials_weaver_id_weavers_id_fk" FOREIGN KEY ("weaver_id") REFERENCES "public"."weavers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_trials" ADD CONSTRAINT "lab_trials_quality_id_qualities_id_fk" FOREIGN KEY ("quality_id") REFERENCES "public"."qualities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_trials" ADD CONSTRAINT "lab_trials_color_id_colors_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."colors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_trials" ADD CONSTRAINT "lab_trials_lab_assistant_id_users_id_fk" FOREIGN KEY ("lab_assistant_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lab_trials" ADD CONSTRAINT "lab_trials_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outward_bills" ADD CONSTRAINT "outward_bills_lot_id_inward_lots_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."inward_lots"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outward_bills" ADD CONSTRAINT "outward_bills_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outward_bills" ADD CONSTRAINT "outward_bills_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outward_items" ADD CONSTRAINT "outward_items_outward_bill_id_outward_bills_id_fk" FOREIGN KEY ("outward_bill_id") REFERENCES "public"."outward_bills"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outward_items" ADD CONSTRAINT "outward_items_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "program_steps" ADD CONSTRAINT "program_steps_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "program_steps" ADD CONSTRAINT "program_steps_process_id_processes_id_fk" FOREIGN KEY ("process_id") REFERENCES "public"."processes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "programs" ADD CONSTRAINT "programs_lot_id_inward_lots_id_fk" FOREIGN KEY ("lot_id") REFERENCES "public"."inward_lots"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "programs" ADD CONSTRAINT "programs_shade_split_id_shade_splits_id_fk" FOREIGN KEY ("shade_split_id") REFERENCES "public"."shade_splits"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "programs" ADD CONSTRAINT "programs_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "programs" ADD CONSTRAINT "programs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "machine_breakdowns" ADD CONSTRAINT "machine_breakdowns_machine_id_machines_id_fk" FOREIGN KEY ("machine_id") REFERENCES "public"."machines"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "machine_breakdowns" ADD CONSTRAINT "machine_breakdowns_program_step_id_program_steps_id_fk" FOREIGN KEY ("program_step_id") REFERENCES "public"."program_steps"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "machine_breakdowns" ADD CONSTRAINT "machine_breakdowns_reported_by_users_id_fk" FOREIGN KEY ("reported_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "machine_breakdowns" ADD CONSTRAINT "machine_breakdowns_rerouted_to_machine_id_machines_id_fk" FOREIGN KEY ("rerouted_to_machine_id") REFERENCES "public"."machines"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qc_records" ADD CONSTRAINT "qc_records_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qc_records" ADD CONSTRAINT "qc_records_process_execution_id_process_executions_id_fk" FOREIGN KEY ("process_execution_id") REFERENCES "public"."process_executions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qc_records" ADD CONSTRAINT "qc_records_inspector_id_users_id_fk" FOREIGN KEY ("inspector_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rework_requests" ADD CONSTRAINT "rework_requests_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rework_requests" ADD CONSTRAINT "rework_requests_qc_record_id_qc_records_id_fk" FOREIGN KEY ("qc_record_id") REFERENCES "public"."qc_records"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rework_requests" ADD CONSTRAINT "rework_requests_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rework_requests" ADD CONSTRAINT "rework_requests_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_chemicals" ADD CONSTRAINT "recipe_chemicals_recipe_step_id_recipe_steps_id_fk" FOREIGN KEY ("recipe_step_id") REFERENCES "public"."recipe_steps"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_chemicals" ADD CONSTRAINT "recipe_chemicals_chemical_id_chemicals_id_fk" FOREIGN KEY ("chemical_id") REFERENCES "public"."chemicals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_steps" ADD CONSTRAINT "recipe_steps_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_steps" ADD CONSTRAINT "recipe_steps_process_id_processes_id_fk" FOREIGN KEY ("process_id") REFERENCES "public"."processes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_steps" ADD CONSTRAINT "recipe_steps_lab_trial_id_lab_trials_id_fk" FOREIGN KEY ("lab_trial_id") REFERENCES "public"."lab_trials"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_weaver_id_weavers_id_fk" FOREIGN KEY ("weaver_id") REFERENCES "public"."weavers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_quality_id_qualities_id_fk" FOREIGN KEY ("quality_id") REFERENCES "public"."qualities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_color_id_colors_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."colors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_permissions_id_fk" FOREIGN KEY ("permission_id") REFERENCES "public"."permissions"("id") ON DELETE no action ON UPDATE no action;