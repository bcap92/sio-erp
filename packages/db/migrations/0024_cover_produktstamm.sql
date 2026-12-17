CREATE TYPE "public"."cover_teil_art" AS ENUM('glastyp', 'glasleiste', 'laufprofil');--> statement-breakpoint
CREATE TABLE "cover_system" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"glasleiste_id" uuid NOT NULL,
	"laufprofil_unten_id" uuid NOT NULL,
	"laufprofil_oben_id" uuid NOT NULL,
	"aktiv" boolean DEFAULT true NOT NULL,
	"geaendert_von" text,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cover_system_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "cover_system_glas" (
	"system_id" uuid NOT NULL,
	"glastyp_id" uuid NOT NULL,
	CONSTRAINT "cover_system_glas_system_id_glastyp_id_pk" PRIMARY KEY("system_id","glastyp_id")
);
--> statement-breakpoint
CREATE TABLE "cover_teil" (
	"artikel_id" uuid PRIMARY KEY NOT NULL,
	"art" "cover_teil_art" NOT NULL,
	"eigenschaften" jsonb NOT NULL,
	"geaendert_von" text,
	"geaendert_am" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cover_system" ADD CONSTRAINT "cover_system_glasleiste_id_artikel_id_fk" FOREIGN KEY ("glasleiste_id") REFERENCES "public"."artikel"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_system" ADD CONSTRAINT "cover_system_laufprofil_unten_id_artikel_id_fk" FOREIGN KEY ("laufprofil_unten_id") REFERENCES "public"."artikel"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_system" ADD CONSTRAINT "cover_system_laufprofil_oben_id_artikel_id_fk" FOREIGN KEY ("laufprofil_oben_id") REFERENCES "public"."artikel"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_system" ADD CONSTRAINT "cover_system_geaendert_von_user_id_fk" FOREIGN KEY ("geaendert_von") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_system_glas" ADD CONSTRAINT "cover_system_glas_system_id_cover_system_id_fk" FOREIGN KEY ("system_id") REFERENCES "public"."cover_system"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_system_glas" ADD CONSTRAINT "cover_system_glas_glastyp_id_artikel_id_fk" FOREIGN KEY ("glastyp_id") REFERENCES "public"."artikel"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_teil" ADD CONSTRAINT "cover_teil_artikel_id_artikel_id_fk" FOREIGN KEY ("artikel_id") REFERENCES "public"."artikel"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_teil" ADD CONSTRAINT "cover_teil_geaendert_von_user_id_fk" FOREIGN KEY ("geaendert_von") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;