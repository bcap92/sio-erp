CREATE TABLE "cover_anlage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"projekt_id" uuid NOT NULL,
	"bezeichnung" text NOT NULL,
	"system_id" uuid NOT NULL,
	"glastyp_id" uuid NOT NULL,
	"hoehe" integer NOT NULL,
	"oberflaeche" text,
	"eingabe" jsonb NOT NULL,
	"bemerkung" text,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_von" text,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cover_anlage" ADD CONSTRAINT "cover_anlage_projekt_id_projekt_id_fk" FOREIGN KEY ("projekt_id") REFERENCES "public"."projekt"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_anlage" ADD CONSTRAINT "cover_anlage_system_id_cover_system_id_fk" FOREIGN KEY ("system_id") REFERENCES "public"."cover_system"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_anlage" ADD CONSTRAINT "cover_anlage_glastyp_id_artikel_id_fk" FOREIGN KEY ("glastyp_id") REFERENCES "public"."artikel"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_anlage" ADD CONSTRAINT "cover_anlage_geaendert_von_user_id_fk" FOREIGN KEY ("geaendert_von") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cover_anlage_projekt_idx" ON "cover_anlage" USING btree ("projekt_id");