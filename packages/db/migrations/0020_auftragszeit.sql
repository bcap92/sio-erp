CREATE TABLE "auftragszeit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"benutzer_id" text NOT NULL,
	"projekt_id" uuid NOT NULL,
	"werkauftrag_gang_id" uuid,
	"tag" date NOT NULL,
	"start" timestamp with time zone,
	"ende" timestamp with time zone,
	"minuten" integer,
	"bemerkung" text,
	"storniert" boolean DEFAULT false NOT NULL,
	"grund" text,
	"erfasst_von" text,
	"erfasst_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auftragszeit_art" CHECK (("auftragszeit"."start" is not null) or ("auftragszeit"."minuten" is not null and "auftragszeit"."minuten" > 0)),
	CONSTRAINT "auftragszeit_minuten" CHECK ("auftragszeit"."minuten" is null or "auftragszeit"."minuten" between 0 and 1440)
);
--> statement-breakpoint
ALTER TABLE "auftragszeit" ADD CONSTRAINT "auftragszeit_benutzer_id_user_id_fk" FOREIGN KEY ("benutzer_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auftragszeit" ADD CONSTRAINT "auftragszeit_projekt_id_projekt_id_fk" FOREIGN KEY ("projekt_id") REFERENCES "public"."projekt"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auftragszeit" ADD CONSTRAINT "auftragszeit_werkauftrag_gang_id_werkauftrag_gang_id_fk" FOREIGN KEY ("werkauftrag_gang_id") REFERENCES "public"."werkauftrag_gang"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auftragszeit" ADD CONSTRAINT "auftragszeit_erfasst_von_user_id_fk" FOREIGN KEY ("erfasst_von") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auftragszeit_benutzer_idx" ON "auftragszeit" USING btree ("benutzer_id","tag");--> statement-breakpoint
CREATE INDEX "auftragszeit_gang_idx" ON "auftragszeit" USING btree ("werkauftrag_gang_id");--> statement-breakpoint
CREATE INDEX "auftragszeit_projekt_idx" ON "auftragszeit" USING btree ("projekt_id");