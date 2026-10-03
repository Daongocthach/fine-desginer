-- Tag manager pages: tags of one project and connection, ordered by name
-- (GET /projects/:id/tags/page with offset/limit).
CREATE INDEX "idx_tags_project_datasource_name" ON "tags"("project_id", "datasource_id", "name", "id");
