CREATE TABLE "lagerplatz" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"bezeichnung" text,
	"aktiv" boolean DEFAULT true NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lagerplatz_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "artikel" ADD COLUMN "lagerplatz_id" uuid;--> statement-breakpoint
ALTER TABLE "artikel" ADD CONSTRAINT "artikel_lagerplatz_id_lagerplatz_id_fk" FOREIGN KEY ("lagerplatz_id") REFERENCES "public"."lagerplatz"("id") ON DELETE set null ON UPDATE no action;