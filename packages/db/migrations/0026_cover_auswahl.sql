CREATE TYPE "public"."cover_auswahl_kategorie" AS ENUM('anordnung', 'entwaesserung', 'waermebehandlung', 'dichtung_lp', 'rundschnur_grp', 'buerste_grp', 'oberflaeche');--> statement-breakpoint
CREATE TABLE "cover_auswahl" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kategorie" "cover_auswahl_kategorie" NOT NULL,
	"bezeichnung" text NOT NULL,
	"artikel_id" uuid,
	"reihenfolge" integer DEFAULT 0 NOT NULL,
	"aktiv" boolean DEFAULT true NOT NULL,
	"standard" boolean DEFAULT false NOT NULL,
	"geaendert_von" text,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cover_auswahl" ADD CONSTRAINT "cover_auswahl_artikel_id_artikel_id_fk" FOREIGN KEY ("artikel_id") REFERENCES "public"."artikel"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_auswahl" ADD CONSTRAINT "cover_auswahl_geaendert_von_user_id_fk" FOREIGN KEY ("geaendert_von") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cover_auswahl_kategorie_bezeichnung_idx" ON "cover_auswahl" USING btree ("kategorie","bezeichnung");--> statement-breakpoint
CREATE UNIQUE INDEX "cover_auswahl_standard_idx" ON "cover_auswahl" USING btree ("kategorie") WHERE "standard";
