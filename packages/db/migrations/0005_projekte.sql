CREATE TYPE "public"."projekt_rolle_art" AS ENUM('endkunde', 'besteller', 'rechnung', 'lieferung', 'architekt');--> statement-breakpoint
CREATE TYPE "public"."projekt_status" AS ENUM('anfrage', 'offerte', 'auftrag', 'produktion', 'montage', 'abgerechnet', 'abgeschlossen', 'verloren');--> statement-breakpoint
CREATE TABLE "projekt" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"jahr" integer NOT NULL,
	"laufnummer" integer NOT NULL,
	"index" integer DEFAULT 0 NOT NULL,
	"bezeichnung" text NOT NULL,
	"status" "projekt_status" DEFAULT 'anfrage' NOT NULL,
	"liegenschaft_strasse" text,
	"liegenschaft_plz" text,
	"liegenschaft_ort" text,
	"verantwortlich_id" text,
	"notiz" text,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "projekt_nummer_eindeutig" UNIQUE("jahr","laufnummer","index")
);
--> statement-breakpoint
CREATE TABLE "projekt_kontakt" (
	"projekt_id" uuid NOT NULL,
	"rolle" "projekt_rolle_art" NOT NULL,
	"kontakt_id" uuid NOT NULL,
	CONSTRAINT "projekt_kontakt_projekt_id_rolle_pk" PRIMARY KEY("projekt_id","rolle")
);
--> statement-breakpoint
ALTER TABLE "projekt" ADD CONSTRAINT "projekt_verantwortlich_id_user_id_fk" FOREIGN KEY ("verantwortlich_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projekt_kontakt" ADD CONSTRAINT "projekt_kontakt_projekt_id_projekt_id_fk" FOREIGN KEY ("projekt_id") REFERENCES "public"."projekt"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projekt_kontakt" ADD CONSTRAINT "projekt_kontakt_kontakt_id_kontakt_id_fk" FOREIGN KEY ("kontakt_id") REFERENCES "public"."kontakt"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "projekt_status_idx" ON "projekt" USING btree ("status");--> statement-breakpoint
CREATE INDEX "projekt_kontakt_kontakt_idx" ON "projekt_kontakt" USING btree ("kontakt_id");