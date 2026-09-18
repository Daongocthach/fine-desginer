-- ============================================================================
-- FINE Designer - Web SCADA / HMI Designer
-- Migration: 001_initial_schema.sql
-- Description: Core V1 database schema with UUID PKs, TIMESTAMPTZ, JSONB configs,
--              sensible cascade constraints, indexes, and automated updated_at triggers.
-- ============================================================================

-- Ensure pgcrypto or uuid-ossp if needed (Postgres 13+ includes gen_random_uuid by default)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- TRIGGER FUNCTION: update_updated_at_column
-- ============================================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 1. USERS
-- ============================================================================
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(100) NOT NULL UNIQUE,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    display_name VARCHAR(150),
    status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- 2. PROJECTS
-- Strategy for owner_id ON DELETE RESTRICT:
-- Deleting a User must NOT automatically cascade-delete their projects.
-- Ownership transfer or explicit project removal is required to avoid accidental data loss.
-- ============================================================================
CREATE TABLE projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(200) NOT NULL,
    description TEXT,
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER trg_projects_updated_at
    BEFORE UPDATE ON projects
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- 3. PROJECT_MEMBERS
-- Cascade on project deletion and on user deletion.
-- ============================================================================
CREATE TABLE project_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    permission VARCHAR(50) NOT NULL CHECK (permission IN ('VIEW', 'EDIT', 'ADMIN')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_project_members_project_user UNIQUE (project_id, user_id)
);

-- ============================================================================
-- 4. GATEWAYS
-- A Gateway represents an external server connector.
-- Cascade delete if project is deleted.
-- ============================================================================
CREATE TABLE gateways (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    base_url TEXT NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'OFFLINE',
    config JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER trg_gateways_updated_at
    BEFORE UPDATE ON gateways
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- 5. DATASOURCES
-- Represents PLC / Device connections managed through Gateway.
-- Cascade delete if gateway is deleted.
-- ============================================================================
CREATE TABLE datasources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    gateway_id UUID NOT NULL REFERENCES gateways(id) ON DELETE CASCADE,
    external_id VARCHAR(255) NOT NULL,
    name VARCHAR(200) NOT NULL,
    type VARCHAR(50) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
    config JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_datasources_gateway_external_id UNIQUE (gateway_id, external_id)
);

CREATE TRIGGER trg_datasources_updated_at
    BEFORE UPDATE ON datasources
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- 6. TAGS
-- Industrial SCADA Tag/Variable definition.
-- Cascade delete if datasource is deleted.
-- ============================================================================
CREATE TABLE tags (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    datasource_id UUID NOT NULL REFERENCES datasources(id) ON DELETE CASCADE,
    external_id VARCHAR(255) NOT NULL,
    name VARCHAR(200) NOT NULL,
    address VARCHAR(255) NOT NULL,
    data_type VARCHAR(50) NOT NULL,
    access VARCHAR(50) NOT NULL CHECK (access IN ('READ', 'WRITE', 'READ_WRITE')),
    unit VARCHAR(50),
    config JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_tags_datasource_external_id UNIQUE (datasource_id, external_id)
);

CREATE TRIGGER trg_tags_updated_at
    BEFORE UPDATE ON tags
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- 7. SCREENS
-- SCADA Pages or Popups.
-- Only one startup screen allowed per project via partial unique index.
-- ============================================================================
CREATE TABLE screens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    type VARCHAR(50) NOT NULL DEFAULT 'PAGE' CHECK (type IN ('PAGE', 'POPUP')),
    width INTEGER NOT NULL DEFAULT 1920,
    height INTEGER NOT NULL DEFAULT 1080,
    is_startup BOOLEAN NOT NULL DEFAULT false,
    background VARCHAR(100),
    config JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER trg_screens_updated_at
    BEFORE UPDATE ON screens
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Partial unique index: at most one startup screen per project
CREATE UNIQUE INDEX idx_screens_project_startup
    ON screens (project_id)
    WHERE is_startup = true;

-- ============================================================================
-- 8. WIDGETS
-- Graphic elements on a screen.
-- Cascade delete if screen is deleted.
-- ============================================================================
CREATE TABLE widgets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    screen_id UUID NOT NULL REFERENCES screens(id) ON DELETE CASCADE,
    type VARCHAR(100) NOT NULL,
    name VARCHAR(200) NOT NULL,
    x DOUBLE PRECISION NOT NULL DEFAULT 0,
    y DOUBLE PRECISION NOT NULL DEFAULT 0,
    width DOUBLE PRECISION NOT NULL DEFAULT 100,
    height DOUBLE PRECISION NOT NULL DEFAULT 100,
    z_index INTEGER NOT NULL DEFAULT 0,
    config JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER trg_widgets_updated_at
    BEFORE UPDATE ON widgets
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- 9. WIDGET_BINDINGS
-- Maps widget properties to tags.
-- Cascade delete if widget or tag is deleted.
-- ============================================================================
CREATE TABLE widget_bindings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    widget_id UUID NOT NULL REFERENCES widgets(id) ON DELETE CASCADE,
    tag_id UUID NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    property VARCHAR(100) NOT NULL,
    binding_type VARCHAR(50) NOT NULL DEFAULT 'READ',
    config JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_widget_bindings_widget_prop UNIQUE (widget_id, property)
);

CREATE TRIGGER trg_widget_bindings_updated_at
    BEFORE UPDATE ON widget_bindings
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- 10. WIDGET_ACTIONS
-- Event-driven actions (click, press, etc.) executing write_tag, navigation, etc.
-- Cascade delete if widget is deleted.
-- ============================================================================
CREATE TABLE widget_actions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    widget_id UUID NOT NULL REFERENCES widgets(id) ON DELETE CASCADE,
    event VARCHAR(50) NOT NULL,
    action_type VARCHAR(100) NOT NULL,
    target VARCHAR(255),
    config JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER trg_widget_actions_updated_at
    BEFORE UPDATE ON widget_actions
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- INDEXES
-- ============================================================================

-- projects
CREATE INDEX idx_projects_owner_id ON projects (owner_id);
CREATE INDEX idx_projects_name ON projects (name);

-- project_members
CREATE INDEX idx_project_members_project_id ON project_members (project_id);
CREATE INDEX idx_project_members_user_id ON project_members (user_id);

-- gateways
CREATE INDEX idx_gateways_project_id ON gateways (project_id);
CREATE INDEX idx_gateways_name ON gateways (name);

-- datasources
CREATE INDEX idx_datasources_gateway_id ON datasources (gateway_id);
CREATE INDEX idx_datasources_external_id ON datasources (external_id);
CREATE INDEX idx_datasources_name ON datasources (name);

-- tags
CREATE INDEX idx_tags_datasource_id ON tags (datasource_id);
CREATE INDEX idx_tags_external_id ON tags (external_id);
CREATE INDEX idx_tags_name ON tags (name);
CREATE INDEX idx_tags_address ON tags (address);

-- screens
CREATE INDEX idx_screens_project_id ON screens (project_id);
CREATE INDEX idx_screens_name ON screens (name);

-- widgets
CREATE INDEX idx_widgets_screen_id ON widgets (screen_id);
CREATE INDEX idx_widgets_name ON widgets (name);

-- widget_bindings
CREATE INDEX idx_widget_bindings_widget_id ON widget_bindings (widget_id);
CREATE INDEX idx_widget_bindings_tag_id ON widget_bindings (tag_id);

-- widget_actions
CREATE INDEX idx_widget_actions_widget_id ON widget_actions (widget_id);

-- JSONB GIN Indexes for deep configuration querying
CREATE INDEX idx_widgets_config_gin ON widgets USING gin (config);
CREATE INDEX idx_tags_config_gin ON tags USING gin (config);
