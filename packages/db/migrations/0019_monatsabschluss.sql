CREATE TYPE "public"."monat_status" AS ENUM('bestaetigt', 'freigegeben');--> statement-breakpoint
CREATE TABLE "monatsabschluss" (
	"benutzer_id" text NOT NULL,
	"monat" text NOT NULL,
	"status" "monat_status" NOT NULL,
	"soll_minuten" integer NOT NULL,
	"ist_minuten" integer NOT NULL,
	"saldo_monat" integer NOT NULL,
	"saldo_kumuliert" integer NOT NULL,
	"absenz_tage" jsonb NOT NULL,
	"bestaetigt_von" text,
	"bestaetigt_am" timestamp with time zone NOT NULL,
	"freigegeben_von" text,
	"freigegeben_am" timestamp with time zone,
	CONSTRAINT "monatsabschluss_benutzer_id_monat_pk" PRIMARY KEY("benutzer_id","monat"),
	CONSTRAINT "monatsabschluss_monat" CHECK ("monatsabschluss"."monat" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);
--> statement-breakpoint
ALTER TABLE "monatsabschluss" ADD CONSTRAINT "monatsabschluss_benutzer_id_user_id_fk" FOREIGN KEY ("benutzer_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "monatsabschluss" ADD CONSTRAINT "monatsabschluss_bestaetigt_von_user_id_fk" FOREIGN KEY ("bestaetigt_von") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "monatsabschluss" ADD CONSTRAINT "monatsabschluss_freigegeben_von_user_id_fk" FOREIGN KEY ("freigegeben_von") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;