CREATE TYPE "public"."bestell_status" AS ENUM('entwurf', 'bestellt', 'erledigt', 'storniert');--> statement-breakpoint
CREATE TABLE "bestell_position" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bestellung_id" uuid NOT NULL,
	"pos" integer NOT NULL,
	"artikel_id" uuid NOT NULL,
	"bestellnummer" text,
	"menge_tausendstel" integer NOT NULL,
	"geliefert_tausendstel" integer DEFAULT 0 NOT NULL,
	"preis_rappen" integer,
	CONSTRAINT "bestell_position_artikel" UNIQUE("bestellung_id","artikel_id"),
	CONSTRAINT "bestell_position_werte" CHECK ("bestell_position"."menge_tausendstel" > 0 and "bestell_position"."geliefert_tausendstel" >= 0 and coalesce("bestell_position"."preis_rappen", 0) >= 0)
);
--> statement-breakpoint
CREATE TABLE "bestellung" (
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
	CONSTRAINT "bestellung_nummer_unique" UNIQUE("nummer")
);
--> statement-breakpoint
ALTER TABLE "artikel" ADD COLUMN "zielbestand" integer;--> statement-breakpoint
ALTER TABLE "bestell_position" ADD CONSTRAINT "bestell_position_bestellung_id_bestellung_id_fk" FOREIGN KEY ("bestellung_id") REFERENCES "public"."bestellung"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bestell_position" ADD CONSTRAINT "bestell_position_artikel_id_artikel_id_fk" FOREIGN KEY ("artikel_id") REFERENCES "public"."artikel"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bestellung" ADD CONSTRAINT "bestellung_lieferant_id_kontakt_id_fk" FOREIGN KEY ("lieferant_id") REFERENCES "public"."kontakt"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bestellung" ADD CONSTRAINT "bestellung_erstellt_von_user_id_fk" FOREIGN KEY ("erstellt_von") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bestell_position_artikel_idx" ON "bestell_position" USING btree ("artikel_id");--> statement-breakpoint
CREATE INDEX "bestellung_lieferant_idx" ON "bestellung" USING btree ("lieferant_id");--> statement-breakpoint
CREATE INDEX "bestellung_status_idx" ON "bestellung" USING btree ("status");--> statement-breakpoint
ALTER TABLE "artikel" ADD CONSTRAINT "artikel_zielbestand" CHECK ("artikel"."zielbestand" is null or ("artikel"."zielbestand" >= 0 and ("artikel"."mindestbestand" is null or "artikel"."zielbestand" >= "artikel"."mindestbestand")));