CREATE TYPE "public"."kontakt_art" AS ENUM('firma', 'person');--> statement-breakpoint
CREATE TYPE "public"."kontakt_rolle_art" AS ENUM('endkunde', 'fachpartner', 'lieferant', 'architekt');--> statement-breakpoint
CREATE TABLE "kontakt" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nummer" integer GENERATED ALWAYS AS IDENTITY (sequence name "kontakt_nummer_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 10000 CACHE 1),
	"art" "kontakt_art" NOT NULL,
	"name" text NOT NULL,
	"vorname" text,
	"anrede" text,
	"zusatz" text,
	"firma_id" uuid,
	"funktion" text,
	"strasse" text,
	"plz" text,
	"ort" text,
	"land" text DEFAULT 'CH' NOT NULL,
	"telefon" text,
	"mobile" text,
	"email" text,
	"web" text,
	"notiz" text,
	"suchname" text NOT NULL,
	"aktiv" boolean DEFAULT true NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "kontakt_nummer_unique" UNIQUE("nummer")
);
--> statement-breakpoint
CREATE TABLE "kontakt_rolle" (
	"kontakt_id" uuid NOT NULL,
	"rolle" "kontakt_rolle_art" NOT NULL,
	CONSTRAINT "kontakt_rolle_kontakt_id_rolle_pk" PRIMARY KEY("kontakt_id","rolle")
);
--> statement-breakpoint
ALTER TABLE "kontakt" ADD CONSTRAINT "kontakt_firma_id_kontakt_id_fk" FOREIGN KEY ("firma_id") REFERENCES "public"."kontakt"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kontakt_rolle" ADD CONSTRAINT "kontakt_rolle_kontakt_id_kontakt_id_fk" FOREIGN KEY ("kontakt_id") REFERENCES "public"."kontakt"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "kontakt_suchname_idx" ON "kontakt" USING btree ("suchname");--> statement-breakpoint
CREATE INDEX "kontakt_email_idx" ON "kontakt" USING btree ("email");--> statement-breakpoint
CREATE INDEX "kontakt_firma_idx" ON "kontakt" USING btree ("firma_id");