ALTER TABLE "services" ADD COLUMN "opens_at" timestamp with time zone NOT NULL;--> statement-breakpoint
ALTER TABLE "services" DROP COLUMN "status";--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_opens_before_closes" CHECK ("services"."opens_at" < "services"."closes_at");--> statement-breakpoint
DROP TYPE "public"."service_status";