CREATE TYPE "public"."terminal_art" AS ENUM('terminal', 'tablet');--> statement-breakpoint
CREATE TABLE "badge" (
	"benutzer_id" text PRIMARY KEY NOT NULL,
	"badge_hash" text NOT NULL,
	"pin_hash" text NOT NULL,
	"fehlversuche" integer DEFAULT 0 NOT NULL,
	"gesperrt_bis" timestamp with time zone,
	"gesetzt_von" text,
	"gesetzt_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "badge_badge_hash_unique" UNIQUE("badge_hash")
);
--> statement-breakpoint
CREATE TABLE "terminal" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bezeichnung" text NOT NULL,
	"art" "terminal_art" NOT NULL,
	"schluessel_hash" text NOT NULL,
	"aktiv" boolean DEFAULT true NOT NULL,
	"angelegt_von" text,
	"angelegt_am" timestamp with time zone DEFAULT now() NOT NULL,
	"zuletzt_gesehen" timestamp with time zone,
	CONSTRAINT "terminal_schluessel_hash_unique" UNIQUE("schluessel_hash")
);
--> statement-breakpoint
ALTER TABLE "badge" ADD CONSTRAINT "badge_benutzer_id_user_id_fk" FOREIGN KEY ("benutzer_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "badge" ADD CONSTRAINT "badge_gesetzt_von_user_id_fk" FOREIGN KEY ("gesetzt_von") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "terminal" ADD CONSTRAINT "terminal_angelegt_von_user_id_fk" FOREIGN KEY ("angelegt_von") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;