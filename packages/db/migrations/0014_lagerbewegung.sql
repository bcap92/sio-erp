CREATE TYPE "public"."lagerbewegung_art" AS ENUM('zugang', 'entnahme', 'korrektur');--> statement-breakpoint
CREATE TABLE "lagerbewegung" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"artikel_id" uuid NOT NULL,
	"lagerplatz_id" uuid NOT NULL,
	"art" "lagerbewegung_art" NOT NULL,
	"menge_tausendstel" integer NOT NULL,
	"werkauftrag_id" uuid,
	"bemerkung" text,
	"benutzer_id" text,
	"zeit" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lagerbewegung_richtung" CHECK (("lagerbewegung"."art" = 'zugang' and "lagerbewegung"."menge_tausendstel" > 0) or ("lagerbewegung"."art" = 'entnahme' and "lagerbewegung"."menge_tausendstel" < 0) or ("lagerbewegung"."art" = 'korrektur' and "lagerbewegung"."menge_tausendstel" <> 0))
);
--> statement-breakpoint
ALTER TABLE "lagerbewegung" ADD CONSTRAINT "lagerbewegung_artikel_id_artikel_id_fk" FOREIGN KEY ("artikel_id") REFERENCES "public"."artikel"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lagerbewegung" ADD CONSTRAINT "lagerbewegung_lagerplatz_id_lagerplatz_id_fk" FOREIGN KEY ("lagerplatz_id") REFERENCES "public"."lagerplatz"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lagerbewegung" ADD CONSTRAINT "lagerbewegung_benutzer_id_user_id_fk" FOREIGN KEY ("benutzer_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lagerbewegung_artikel_idx" ON "lagerbewegung" USING btree ("artikel_id","lagerplatz_id");