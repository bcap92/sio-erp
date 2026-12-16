CREATE TABLE "zahlungsempfaenger" (
	"id" integer PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"strasse" text,
	"hausnummer" text,
	"plz" text NOT NULL,
	"ort" text NOT NULL,
	"land" text DEFAULT 'CH' NOT NULL,
	"qr_iban" text NOT NULL,
	"geaendert_von" text,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "zahlungsempfaenger_einzeln" CHECK ("zahlungsempfaenger"."id" = 1)
);
--> statement-breakpoint
ALTER TABLE "zahlungsempfaenger" ADD CONSTRAINT "zahlungsempfaenger_geaendert_von_user_id_fk" FOREIGN KEY ("geaendert_von") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;