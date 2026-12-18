CREATE TABLE "cover_glasbestellung" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nummer" integer DEFAULT nextval('beleg_nummer_seq') NOT NULL,
	"lieferant_id" uuid NOT NULL,
	"status" "bestell_status" DEFAULT 'entwurf' NOT NULL,
	"datum" date NOT NULL,
	"liefertermin" date,
	"bemerkung" text,
	"erstellt_von" text,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"bestellt_am" timestamp with time zone,
	CONSTRAINT "cover_glasbestellung_nummer_unique" UNIQUE("nummer")
);
--> statement-breakpoint
CREATE TABLE "cover_glasbestellung_scheibe" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bestellung_id" uuid NOT NULL,
	"anlage_id" uuid NOT NULL,
	"seite" integer NOT NULL,
	"paneel" integer NOT NULL,
	"glastyp_id" uuid NOT NULL,
	"breite" integer NOT NULL,
	"hoehe" integer NOT NULL,
	"daten" jsonb NOT NULL,
	CONSTRAINT "cover_glasbestellung_scheibe_werte" CHECK ("cover_glasbestellung_scheibe"."seite" > 0 and "cover_glasbestellung_scheibe"."paneel" > 0 and "cover_glasbestellung_scheibe"."breite" > 0 and "cover_glasbestellung_scheibe"."hoehe" > 0)
);
--> statement-breakpoint
ALTER TABLE "cover_glasbestellung" ADD CONSTRAINT "cover_glasbestellung_lieferant_id_kontakt_id_fk" FOREIGN KEY ("lieferant_id") REFERENCES "public"."kontakt"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_glasbestellung" ADD CONSTRAINT "cover_glasbestellung_erstellt_von_user_id_fk" FOREIGN KEY ("erstellt_von") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_glasbestellung_scheibe" ADD CONSTRAINT "cover_glasbestellung_scheibe_bestellung_id_cover_glasbestellung_id_fk" FOREIGN KEY ("bestellung_id") REFERENCES "public"."cover_glasbestellung"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_glasbestellung_scheibe" ADD CONSTRAINT "cover_glasbestellung_scheibe_anlage_id_cover_anlage_id_fk" FOREIGN KEY ("anlage_id") REFERENCES "public"."cover_anlage"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_glasbestellung_scheibe" ADD CONSTRAINT "cover_glasbestellung_scheibe_glastyp_id_artikel_id_fk" FOREIGN KEY ("glastyp_id") REFERENCES "public"."artikel"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cover_glasbestellung_status_idx" ON "cover_glasbestellung" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "cover_glasbestellung_scheibe_idx" ON "cover_glasbestellung_scheibe" USING btree ("bestellung_id","anlage_id","seite","paneel");--> statement-breakpoint
CREATE INDEX "cover_glasbestellung_scheibe_anlage_idx" ON "cover_glasbestellung_scheibe" USING btree ("anlage_id");