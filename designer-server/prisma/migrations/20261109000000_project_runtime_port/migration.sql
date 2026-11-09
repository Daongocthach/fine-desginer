-- AlterTable
ALTER TABLE "projects" ADD COLUMN "runtime_port" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "projects_runtime_port_key" ON "projects"("runtime_port");
