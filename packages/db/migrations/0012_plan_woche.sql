DROP INDEX "werkauftrag_gang_platz_idx";--> statement-breakpoint
ALTER TABLE "werkauftrag_gang" ADD COLUMN "plan_woche" date;--> statement-breakpoint
CREATE INDEX "werkauftrag_gang_platz_idx" ON "werkauftrag_gang" USING btree ("arbeitsplatz_id","plan_woche");--> statement-breakpoint
ALTER TABLE "werkauftrag_gang" ADD CONSTRAINT "werkauftrag_gang_montag_check" CHECK ("werkauftrag_gang"."plan_woche" is null or extract(isodow from "werkauftrag_gang"."plan_woche") = 1);--> statement-breakpoint
ALTER TABLE "werkauftrag_gang" DROP COLUMN "start";--> statement-breakpoint
ALTER TABLE "werkauftrag_gang" DROP COLUMN "ende";