CREATE TABLE "cover_verschlussbestellung" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nummer" integer DEFAULT nextval('beleg_nummer_seq') NOT NULL,
	"lieferant_id" uuid NOT NULL,
	"gruppe" text NOT NULL,
	"status" "bestell_status" DEFAULT 'entwurf' NOT NULL,
	"datum" date NOT NULL,
	"liefertermin" date,
	"bemerkung" text,
	"erstellt_von" text,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"bestellt_am" timestamp with time zone,
	CONSTRAINT "cover_verschlussbestellung_nummer_unique" UNIQUE("nummer"),
	CONSTRAINT "cover_verschlussbestellung_gruppe" CHECK ("cover_verschlussbestellung"."gruppe" in ('seil', 'drehgriff'))
);
--> statement-breakpoint
CREATE TABLE "cover_verschlussbestellung_teil" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bestellung_id" uuid NOT NULL,
	"anlage_id" uuid NOT NULL,
	"seite" integer NOT NULL,
	"paneel" integer NOT NULL,
	"daten" jsonb NOT NULL,
	CONSTRAINT "cover_verschlussbestellung_teil_werte" CHECK ("cover_verschlussbestellung_teil"."seite" > 0 and "cover_verschlussbestellung_teil"."paneel" > 0)
);
--> statement-breakpoint
ALTER TABLE "cover_auswahl" ADD COLUMN "einkauf" jsonb;--> statement-breakpoint
ALTER TABLE "cover_verschlussbestellung" ADD CONSTRAINT "cover_verschlussbestellung_lieferant_id_kontakt_id_fk" FOREIGN KEY ("lieferant_id") REFERENCES "public"."kontakt"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_verschlussbestellung" ADD CONSTRAINT "cover_verschlussbestellung_erstellt_von_user_id_fk" FOREIGN KEY ("erstellt_von") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_verschlussbestellung_teil" ADD CONSTRAINT "cover_verschlussbestellung_teil_bestellung_id_cover_verschlussbestellung_id_fk" FOREIGN KEY ("bestellung_id") REFERENCES "public"."cover_verschlussbestellung"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_verschlussbestellung_teil" ADD CONSTRAINT "cover_verschlussbestellung_teil_anlage_id_cover_anlage_id_fk" FOREIGN KEY ("anlage_id") REFERENCES "public"."cover_anlage"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cover_verschlussbestellung_status_idx" ON "cover_verschlussbestellung" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "cover_verschlussbestellung_teil_idx" ON "cover_verschlussbestellung_teil" USING btree ("bestellung_id","anlage_id","seite","paneel");--> statement-breakpoint
CREATE INDEX "cover_verschlussbestellung_teil_anlage_idx" ON "cover_verschlussbestellung_teil" USING btree ("anlage_id");