ALTER TABLE "kontakt" ADD COLUMN "zahlungsfrist_tage" integer;--> statement-breakpoint
ALTER TABLE "beleg" ADD COLUMN "zahlungsfrist_tage" integer;--> statement-breakpoint
ALTER TABLE "kontakt" ADD CONSTRAINT "kontakt_zahlungsfrist_bereich" CHECK ("kontakt"."zahlungsfrist_tage" between 0 and 365);--> statement-breakpoint
INSERT INTO "vorgabe" ("schluessel", "bereich", "bezeichnung", "einheit", "herkunft") VALUES ('kalkulation.zahlungsfrist_tage', 'kalkulation', 'Zahlungsfrist allgemein (wenn der Fachpartner keine eigene hat)', 'Tage', 'Entscheid Burak 16.12.2026; Wert durch Administrator erfassen') ON CONFLICT DO NOTHING;
