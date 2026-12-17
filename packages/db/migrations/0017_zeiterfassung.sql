CREATE TYPE "public"."stempel_art" AS ENUM('kommen', 'gehen', 'pause_beginn', 'pause_ende');--> statement-breakpoint
CREATE TYPE "public"."stempel_quelle" AS ENUM('browser', 'terminal', 'tablet', 'handy', 'nachtrag');--> statement-breakpoint
CREATE TABLE "arbeitszeitmodell" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"benutzer_id" text NOT NULL,
	"gueltig_ab" date NOT NULL,
	"wochen_minuten_100" integer NOT NULL,
	"pensum_bp" integer NOT NULL,
	"erfasst_von" text,
	"erfasst_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "arbeitszeitmodell_werte" CHECK ("arbeitszeitmodell"."wochen_minuten_100" between 1 and 4200 and "arbeitszeitmodell"."pensum_bp" between 1 and 10000)
);
--> statement-breakpoint
CREATE TABLE "feiertag" (
	"datum" date PRIMARY KEY NOT NULL,
	"bezeichnung" text NOT NULL,
	"anteil_prozent" integer NOT NULL,
	CONSTRAINT "feiertag_anteil" CHECK ("feiertag"."anteil_prozent" in (50, 100))
);
--> statement-breakpoint
CREATE TABLE "stempelung" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"benutzer_id" text NOT NULL,
	"zeitpunkt" timestamp with time zone NOT NULL,
	"art" "stempel_art" NOT NULL,
	"quelle" "stempel_quelle" NOT NULL,
	"grund" text,
	"storniert" boolean DEFAULT false NOT NULL,
	"erfasst_von" text,
	"erfasst_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stempelung_grund" CHECK ("stempelung"."quelle" <> 'nachtrag' or "stempelung"."grund" is not null)
);
--> statement-breakpoint
ALTER TABLE "arbeitszeitmodell" ADD CONSTRAINT "arbeitszeitmodell_benutzer_id_user_id_fk" FOREIGN KEY ("benutzer_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arbeitszeitmodell" ADD CONSTRAINT "arbeitszeitmodell_erfasst_von_user_id_fk" FOREIGN KEY ("erfasst_von") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stempelung" ADD CONSTRAINT "stempelung_benutzer_id_user_id_fk" FOREIGN KEY ("benutzer_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stempelung" ADD CONSTRAINT "stempelung_erfasst_von_user_id_fk" FOREIGN KEY ("erfasst_von") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "arbeitszeitmodell_benutzer_idx" ON "arbeitszeitmodell" USING btree ("benutzer_id","gueltig_ab");--> statement-breakpoint
CREATE INDEX "stempelung_benutzer_zeit_idx" ON "stempelung" USING btree ("benutzer_id","zeitpunkt");