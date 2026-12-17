CREATE TYPE "public"."zeitkorrektur_art" AS ENUM('auszahlung', 'korrektur');--> statement-breakpoint
CREATE TABLE "zeitkorrektur" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"benutzer_id" text NOT NULL,
	"art" "zeitkorrektur_art" NOT NULL,
	"tag" date NOT NULL,
	"minuten" integer NOT NULL,
	"grund" text NOT NULL,
	"status" "absenz_status" NOT NULL,
	"erfasst_von" text,
	"erfasst_am" timestamp with time zone DEFAULT now() NOT NULL,
	"entschieden_von" text,
	"entschieden_am" timestamp with time zone,
	"entscheid_grund" text,
	CONSTRAINT "zeitkorrektur_minuten" CHECK ("zeitkorrektur"."minuten" <> 0 and abs("zeitkorrektur"."minuten") <= 60000 and ("zeitkorrektur"."art" <> 'auszahlung' or "zeitkorrektur"."minuten" < 0))
);
--> statement-breakpoint
ALTER TABLE "monatsabschluss" ADD COLUMN "auszahlung_minuten" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "zeitkorrektur" ADD CONSTRAINT "zeitkorrektur_benutzer_id_user_id_fk" FOREIGN KEY ("benutzer_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zeitkorrektur" ADD CONSTRAINT "zeitkorrektur_erfasst_von_user_id_fk" FOREIGN KEY ("erfasst_von") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zeitkorrektur" ADD CONSTRAINT "zeitkorrektur_entschieden_von_user_id_fk" FOREIGN KEY ("entschieden_von") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "zeitkorrektur_benutzer_idx" ON "zeitkorrektur" USING btree ("benutzer_id","tag");