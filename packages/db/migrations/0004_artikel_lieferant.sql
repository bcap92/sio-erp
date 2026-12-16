CREATE TABLE "artikel_lieferant" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"artikel_id" uuid NOT NULL,
	"lieferant_id" uuid NOT NULL,
	"bestellnummer" text,
	"preis_rappen" integer,
	"mindestmenge" integer,
	"verpackungseinheit" integer,
	"lieferzeit_tage" integer,
	"bevorzugt" boolean DEFAULT false NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "artikel_lieferant_eindeutig" UNIQUE("artikel_id","lieferant_id"),
	CONSTRAINT "artikel_lieferant_werte" CHECK (coalesce("artikel_lieferant"."preis_rappen", 0) >= 0 and coalesce("artikel_lieferant"."mindestmenge", 1) > 0 and coalesce("artikel_lieferant"."verpackungseinheit", 1) > 0 and coalesce("artikel_lieferant"."lieferzeit_tage", 0) >= 0)
);
--> statement-breakpoint
ALTER TABLE "artikel_lieferant" ADD CONSTRAINT "artikel_lieferant_artikel_id_artikel_id_fk" FOREIGN KEY ("artikel_id") REFERENCES "public"."artikel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "artikel_lieferant" ADD CONSTRAINT "artikel_lieferant_lieferant_id_kontakt_id_fk" FOREIGN KEY ("lieferant_id") REFERENCES "public"."kontakt"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "artikel_lieferant_ein_bevorzugter" ON "artikel_lieferant" USING btree ("artikel_id") WHERE "artikel_lieferant"."bevorzugt";--> statement-breakpoint
CREATE INDEX "artikel_lieferant_lieferant_idx" ON "artikel_lieferant" USING btree ("lieferant_id");