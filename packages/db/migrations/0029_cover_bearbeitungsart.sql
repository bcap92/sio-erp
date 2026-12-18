CREATE TABLE "cover_bearbeitungsart" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nummer" text NOT NULL,
	"name" text NOT NULL,
	"beschreibung" text,
	"ziel" text NOT NULL,
	"angaben" jsonb NOT NULL,
	"eigenschaften" jsonb NOT NULL,
	"nc" jsonb NOT NULL,
	"aktiv" boolean DEFAULT true NOT NULL,
	"geaendert_von" text,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cover_bearbeitungsart_nummer_unique" UNIQUE("nummer")
);
--> statement-breakpoint
ALTER TABLE "cover_bearbeitungsart" ADD CONSTRAINT "cover_bearbeitungsart_geaendert_von_user_id_fk" FOREIGN KEY ("geaendert_von") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;