CREATE TABLE "arbeitsgang" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"arbeitsplan_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"bezeichnung" text NOT NULL,
	"arbeitsplatz_id" uuid NOT NULL,
	"ruestzeit_sekunden" integer NOT NULL,
	"stueckzeit_sekunden" integer NOT NULL,
	CONSTRAINT "arbeitsgang_position_unique" UNIQUE("arbeitsplan_id","position"),
	CONSTRAINT "arbeitsgang_zeiten_check" CHECK ("arbeitsgang"."ruestzeit_sekunden" >= 0 and "arbeitsgang"."stueckzeit_sekunden" >= 0 and "arbeitsgang"."position" > 0)
);
--> statement-breakpoint
CREATE TABLE "arbeitsplan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bezeichnung" text NOT NULL,
	"artikel_id" uuid,
	"aktiv" boolean DEFAULT true NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "arbeitsplan_bezeichnung_unique" UNIQUE("bezeichnung"),
	CONSTRAINT "arbeitsplan_artikel_id_unique" UNIQUE("artikel_id")
);
--> statement-breakpoint
CREATE TABLE "arbeitsplatz" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kuerzel" text NOT NULL,
	"bezeichnung" text NOT NULL,
	"maschine" boolean DEFAULT false NOT NULL,
	"kapazitaet_minuten_woche" integer NOT NULL,
	"aktiv" boolean DEFAULT true NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "arbeitsplatz_kuerzel_unique" UNIQUE("kuerzel"),
	CONSTRAINT "arbeitsplatz_kapazitaet_check" CHECK ("arbeitsplatz"."kapazitaet_minuten_woche" between 0 and 10080)
);
--> statement-breakpoint
ALTER TABLE "arbeitsgang" ADD CONSTRAINT "arbeitsgang_arbeitsplan_id_arbeitsplan_id_fk" FOREIGN KEY ("arbeitsplan_id") REFERENCES "public"."arbeitsplan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arbeitsgang" ADD CONSTRAINT "arbeitsgang_arbeitsplatz_id_arbeitsplatz_id_fk" FOREIGN KEY ("arbeitsplatz_id") REFERENCES "public"."arbeitsplatz"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arbeitsplan" ADD CONSTRAINT "arbeitsplan_artikel_id_artikel_id_fk" FOREIGN KEY ("artikel_id") REFERENCES "public"."artikel"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "arbeitsgang_plan_idx" ON "arbeitsgang" USING btree ("arbeitsplan_id");