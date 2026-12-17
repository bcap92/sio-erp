CREATE TABLE "werkauftrag" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"projekt_id" uuid NOT NULL,
	"ab_beleg_id" uuid NOT NULL,
	"ab_nummer" integer NOT NULL,
	"liefertermin" date,
	"erstellt_von" text,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "werkauftrag_ab_beleg_id_unique" UNIQUE("ab_beleg_id")
);
--> statement-breakpoint
CREATE TABLE "werkauftrag_gang" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"werkauftrag_id" uuid NOT NULL,
	"ab_pos" integer NOT NULL,
	"produkt" text NOT NULL,
	"menge_tausendstel" integer NOT NULL,
	"position" integer NOT NULL,
	"bezeichnung" text NOT NULL,
	"arbeitsplatz_id" uuid NOT NULL,
	"vorgabe_sekunden" integer NOT NULL,
	"start" date,
	"ende" date,
	CONSTRAINT "werkauftrag_gang_unique" UNIQUE("werkauftrag_id","ab_pos","position"),
	CONSTRAINT "werkauftrag_gang_vorgabe_check" CHECK ("werkauftrag_gang"."vorgabe_sekunden" >= 0)
);
--> statement-breakpoint
ALTER TABLE "beleg" ADD COLUMN "liefertermin" date;--> statement-breakpoint
ALTER TABLE "werkauftrag" ADD CONSTRAINT "werkauftrag_projekt_id_projekt_id_fk" FOREIGN KEY ("projekt_id") REFERENCES "public"."projekt"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "werkauftrag" ADD CONSTRAINT "werkauftrag_ab_beleg_id_beleg_id_fk" FOREIGN KEY ("ab_beleg_id") REFERENCES "public"."beleg"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "werkauftrag" ADD CONSTRAINT "werkauftrag_erstellt_von_user_id_fk" FOREIGN KEY ("erstellt_von") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "werkauftrag_gang" ADD CONSTRAINT "werkauftrag_gang_werkauftrag_id_werkauftrag_id_fk" FOREIGN KEY ("werkauftrag_id") REFERENCES "public"."werkauftrag"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "werkauftrag_gang" ADD CONSTRAINT "werkauftrag_gang_arbeitsplatz_id_arbeitsplatz_id_fk" FOREIGN KEY ("arbeitsplatz_id") REFERENCES "public"."arbeitsplatz"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "werkauftrag_projekt_idx" ON "werkauftrag" USING btree ("projekt_id");--> statement-breakpoint
CREATE INDEX "werkauftrag_gang_platz_idx" ON "werkauftrag_gang" USING btree ("arbeitsplatz_id");