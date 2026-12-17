CREATE TYPE "public"."absenz_art" AS ENUM('ferien', 'krankheit', 'unfall', 'militaer', 'weiterbildung', 'kompensation');--> statement-breakpoint
CREATE TYPE "public"."absenz_status" AS ENUM('beantragt', 'bewilligt', 'abgelehnt', 'zurueckgezogen', 'storniert');--> statement-breakpoint
CREATE TABLE "absenz" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"benutzer_id" text NOT NULL,
	"art" "absenz_art" NOT NULL,
	"von" date NOT NULL,
	"bis" date NOT NULL,
	"halbtag" boolean DEFAULT false NOT NULL,
	"bemerkung" text,
	"status" "absenz_status" NOT NULL,
	"erfasst_von" text,
	"erfasst_am" timestamp with time zone DEFAULT now() NOT NULL,
	"entschieden_von" text,
	"entschieden_am" timestamp with time zone,
	"grund" text,
	CONSTRAINT "absenz_zeitraum" CHECK ("absenz"."bis" >= "absenz"."von" and (not "absenz"."halbtag" or "absenz"."von" = "absenz"."bis"))
);
--> statement-breakpoint
CREATE TABLE "ferienanspruch" (
	"benutzer_id" text NOT NULL,
	"jahr" integer NOT NULL,
	"tage_zehntel" integer NOT NULL,
	"erfasst_von" text,
	"erfasst_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ferienanspruch_benutzer_id_jahr_pk" PRIMARY KEY("benutzer_id","jahr"),
	CONSTRAINT "ferienanspruch_tage" CHECK ("ferienanspruch"."tage_zehntel" between 0 and 3650)
);
--> statement-breakpoint
ALTER TABLE "absenz" ADD CONSTRAINT "absenz_benutzer_id_user_id_fk" FOREIGN KEY ("benutzer_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "absenz" ADD CONSTRAINT "absenz_erfasst_von_user_id_fk" FOREIGN KEY ("erfasst_von") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "absenz" ADD CONSTRAINT "absenz_entschieden_von_user_id_fk" FOREIGN KEY ("entschieden_von") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ferienanspruch" ADD CONSTRAINT "ferienanspruch_benutzer_id_user_id_fk" FOREIGN KEY ("benutzer_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ferienanspruch" ADD CONSTRAINT "ferienanspruch_erfasst_von_user_id_fk" FOREIGN KEY ("erfasst_von") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "absenz_benutzer_idx" ON "absenz" USING btree ("benutzer_id","von");