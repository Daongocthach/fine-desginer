-- Migration 051: Runtime per dedicated port
-- Adds unique runtime_port column to projects table
ALTER TABLE "projects" ADD COLUMN "runtime_port" INTEGER;
CREATE UNIQUE INDEX "projects_runtime_port_key" ON "projects"("runtime_port");
