CREATE TYPE "public"."beschaffung" AS ENUM('lagergefuehrt', 'auftragsbezogen');--> statement-breakpoint
CREATE TYPE "public"."preisart" AS ENUM('einstand', 'kalkulation');--> statement-breakpoint
CREATE TYPE "public"."vorgabe_bereich" AS ENUM('cover_technik', 'kalkulation');--> statement-breakpoint
CREATE TABLE "artikel" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nummer" text NOT NULL,
	"bezeichnung" text NOT NULL,
	"einheit" text NOT NULL,
	"beschaffung" "beschaffung" DEFAULT 'lagergefuehrt' NOT NULL,
	"lagerlaenge_mm" integer,
	"abwicklung_mm" integer,
	"abwicklung_eloxiert_mm" integer,
	"mindestbestand" integer,
	"aktiv" boolean DEFAULT true NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "artikel_nummer_unique" UNIQUE("nummer")
);
--> statement-breakpoint
CREATE TABLE "artikel_preis" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"artikel_id" uuid NOT NULL,
	"preisart" "preisart" NOT NULL,
	"betrag_rappen" integer NOT NULL,
	"gueltig_ab" date NOT NULL,
	"erfasst_von" text,
	"erfasst_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "artikel_preis_eindeutig" UNIQUE("artikel_id","preisart","gueltig_ab")
);
--> statement-breakpoint
CREATE TABLE "einheit" (
	"kuerzel" text PRIMARY KEY NOT NULL,
	"bezeichnung" text NOT NULL,
	"aktiv" boolean DEFAULT true NOT NULL,
	"erstellt_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vorgabe" (
	"schluessel" text PRIMARY KEY NOT NULL,
	"bereich" "vorgabe_bereich" NOT NULL,
	"bezeichnung" text NOT NULL,
	"einheit" text,
	"herkunft" text
);
--> statement-breakpoint
CREATE TABLE "vorgabe_wert" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"schluessel" text NOT NULL,
	"wert" numeric NOT NULL,
	"gueltig_ab" date NOT NULL,
	"erfasst_von" text,
	"erfasst_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vorgabe_wert_eindeutig" UNIQUE("schluessel","gueltig_ab")
);
--> statement-breakpoint
ALTER TABLE "artikel" ADD CONSTRAINT "artikel_einheit_einheit_kuerzel_fk" FOREIGN KEY ("einheit") REFERENCES "public"."einheit"("kuerzel") ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE "artikel_preis" ADD CONSTRAINT "artikel_preis_artikel_id_artikel_id_fk" FOREIGN KEY ("artikel_id") REFERENCES "public"."artikel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "artikel_preis" ADD CONSTRAINT "artikel_preis_erfasst_von_user_id_fk" FOREIGN KEY ("erfasst_von") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vorgabe_wert" ADD CONSTRAINT "vorgabe_wert_schluessel_vorgabe_schluessel_fk" FOREIGN KEY ("schluessel") REFERENCES "public"."vorgabe"("schluessel") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vorgabe_wert" ADD CONSTRAINT "vorgabe_wert_erfasst_von_user_id_fk" FOREIGN KEY ("erfasst_von") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "artikel_bezeichnung_idx" ON "artikel" USING btree ("bezeichnung");--> statement-breakpoint
INSERT INTO "einheit" ("kuerzel", "bezeichnung") VALUES ('Stk', 'Stück'), ('m', 'Meter'), ('m²', 'Quadratmeter'), ('kg', 'Kilogramm');
