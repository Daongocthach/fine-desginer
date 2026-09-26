BEGIN;

CREATE TABLE project_datasources (
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  datasource_id UUID NOT NULL REFERENCES datasources(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (project_id, datasource_id)
);
CREATE INDEX idx_project_datasources_datasource_id ON project_datasources(datasource_id);
INSERT INTO project_datasources (project_id, datasource_id)
SELECT g.project_id, d.id FROM datasources d JOIN gateways g ON g.id = d.gateway_id
ON CONFLICT DO NOTHING;

COMMIT;
