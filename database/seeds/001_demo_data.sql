-- ============================================================================
-- FINE Designer - Web SCADA / HMI Designer
-- Seed Data: 001_demo_data.sql
-- Description: Sample baseline data for development, testing, and validation.
-- ============================================================================

DO $$
DECLARE
    v_admin_id UUID;
    v_engineer_id UUID;
    v_operator_id UUID;
    v_project_id UUID;
    v_gateway_id UUID;
    v_datasource_id UUID;
    v_tag_motor_running_id UUID;
    v_tag_motor_speed_id UUID;
    v_tag_prod_count_id UUID;
    v_tag_temp_id UUID;
    v_screen_main_id UUID;
    v_screen_details_id UUID;
    v_widget_led_id UUID;
    v_widget_gauge_id UUID;
    v_widget_text_id UUID;
BEGIN
    -- 1. Create Demo Users for system roles
    INSERT INTO users (id, username, email, password_hash, display_name, role, status)
    VALUES (
        'a0000000-0000-0000-0000-000000000001',
        'admin',
        'admin@finepro.com',
        '$2b$12$2Fs6Qd8p5xlT..0QG2CDtuYt05DqoXzTLjjOfkwIIvaA2b3FKT2Dq',
        'FINE Administrator',
        'ADMIN',
        'ACTIVE'
    )
    ON CONFLICT (email) DO UPDATE SET
        username = EXCLUDED.username,
        password_hash = EXCLUDED.password_hash,
        display_name = EXCLUDED.display_name,
        role = EXCLUDED.role,
        status = EXCLUDED.status
    RETURNING id INTO v_admin_id;

    INSERT INTO users (id, username, email, password_hash, display_name, role, status)
    VALUES (
        'a0000000-0000-0000-0000-000000000002',
        'engineer',
        'engineer@finepro.com',
        '$2b$12$XB/jauvuw7PFZ602ql5vp.VlUiKpA/DrHFQw7TQByYc0CJbjWrrWy',
        'FINE Engineer',
        'ENGINEER',
        'ACTIVE'
    )
    ON CONFLICT (email) DO UPDATE SET
        username = EXCLUDED.username,
        password_hash = EXCLUDED.password_hash,
        display_name = EXCLUDED.display_name,
        role = EXCLUDED.role,
        status = EXCLUDED.status
    RETURNING id INTO v_engineer_id;

    INSERT INTO users (id, username, email, password_hash, display_name, role, status)
    VALUES (
        'a0000000-0000-0000-0000-000000000003',
        'operator',
        'operator@finepro.com',
        '$2b$12$xba/T./WoxEW4aTxhXrhHO2OibiBlT34Q.HOpvIcuWsc6QlvQfGHq',
        'FINE Operator',
        'OPERATOR',
        'ACTIVE'
    )
    ON CONFLICT (email) DO UPDATE SET
        username = EXCLUDED.username,
        password_hash = EXCLUDED.password_hash,
        display_name = EXCLUDED.display_name,
        role = EXCLUDED.role,
        status = EXCLUDED.status
    RETURNING id INTO v_operator_id;

    -- 2. Create Demo Project
    INSERT INTO projects (id, name, description, owner_id, status)
    VALUES (
        'b0000000-0000-0000-0000-000000000001',
        'Smart Factory Line',
        'Primary SCADA dashboard for Smart Factory Line monitoring and control',
        v_engineer_id,
        'RUNNING'
    )
    ON CONFLICT (id) DO UPDATE 
    SET name = EXCLUDED.name,
        owner_id = EXCLUDED.owner_id,
        status = EXCLUDED.status
    RETURNING id INTO v_project_id;

    -- 3. Add role-specific project memberships
    INSERT INTO project_members (project_id, user_id, permission)
    VALUES
        (v_project_id, v_admin_id, 'ADMIN'),
        (v_project_id, v_engineer_id, 'ADMIN'),
        (v_project_id, v_operator_id, 'VIEW')
    ON CONFLICT (project_id, user_id) DO UPDATE
    SET permission = EXCLUDED.permission;

    -- 4. Create Gateway
    INSERT INTO gateways (id, project_id, name, base_url, status, config)
    VALUES (
        'c0000000-0000-0000-0000-000000000001',
        v_project_id,
        'Main Gateway',
        'http://192.168.1.50:8080',
        'ONLINE',
        '{"timeout_ms": 5000, "retry_attempts": 3, "protocol": "HTTP", "health_check_interval_sec": 10}'::jsonb
    )
    ON CONFLICT (id) DO UPDATE 
    SET base_url = EXCLUDED.base_url
    RETURNING id INTO v_gateway_id;

    -- 5. Create Datasource
    INSERT INTO datasources (id, gateway_id, external_id, name, type, status, config)
    VALUES (
        'd0000000-0000-0000-0000-000000000001',
        v_gateway_id,
        'PLC_Line_01',
        'PLC_Line_01',
        'OPC_UA',
        'ACTIVE',
        '{"endpoint": "opc.tcp://192.168.1.10:4840", "security_mode": "None", "scan_rate_ms": 100}'::jsonb
    )
    ON CONFLICT (gateway_id, external_id) DO UPDATE 
    SET name = EXCLUDED.name
    RETURNING id INTO v_datasource_id;

    -- 6. Create Tags
    -- Tag 1: MotorRunning BOOL
    INSERT INTO tags (id, datasource_id, external_id, name, address, data_type, access, unit, config)
    VALUES (
        'e0000000-0000-0000-0000-000000000001',
        v_datasource_id,
        'TAG_MOTOR_RUNNING',
        'MotorRunning',
        'DB1.DBX0.0',
        'BOOL',
        'READ',
        NULL,
        '{"description": "Main line motor running state", "alarm_enabled": false}'::jsonb
    )
    ON CONFLICT (datasource_id, external_id) DO UPDATE 
    SET name = EXCLUDED.name
    RETURNING id INTO v_tag_motor_running_id;

    -- Tag 2: MotorSpeed FLOAT
    INSERT INTO tags (id, datasource_id, external_id, name, address, data_type, access, unit, config)
    VALUES (
        'e0000000-0000-0000-0000-000000000002',
        v_datasource_id,
        'TAG_MOTOR_SPEED',
        'MotorSpeed',
        'DB1.DBD2',
        'FLOAT',
        'READ_WRITE',
        'RPM',
        '{"min": 0, "max": 3000, "description": "Conveyor drive motor RPM"}'::jsonb
    )
    ON CONFLICT (datasource_id, external_id) DO UPDATE 
    SET name = EXCLUDED.name
    RETURNING id INTO v_tag_motor_speed_id;

    -- Tag 3: ProductionCount INT
    INSERT INTO tags (id, datasource_id, external_id, name, address, data_type, access, unit, config)
    VALUES (
        'e0000000-0000-0000-0000-000000000003',
        v_datasource_id,
        'TAG_PRODUCTION_COUNT',
        'ProductionCount',
        'DB1.DBD6',
        'INT',
        'READ',
        'pcs',
        '{"min": 0, "description": "Current shift total parts produced"}'::jsonb
    )
    ON CONFLICT (datasource_id, external_id) DO UPDATE 
    SET name = EXCLUDED.name
    RETURNING id INTO v_tag_prod_count_id;

    -- Tag 4: Temperature FLOAT
    INSERT INTO tags (id, datasource_id, external_id, name, address, data_type, access, unit, config)
    VALUES (
        'e0000000-0000-0000-0000-000000000004',
        v_datasource_id,
        'TAG_TEMPERATURE',
        'Temperature',
        'DB1.DBD10',
        'FLOAT',
        'READ',
        '°C',
        '{"min": -20, "max": 150, "description": "Motor stator temperature"}'::jsonb
    )
    ON CONFLICT (datasource_id, external_id) DO UPDATE 
    SET name = EXCLUDED.name
    RETURNING id INTO v_tag_temp_id;

    -- 7. Create Screens
    -- Screen 1: Main Dashboard (Startup)
    INSERT INTO screens (id, project_id, name, type, width, height, is_startup, background, config)
    VALUES (
        'f0000000-0000-0000-0000-000000000001',
        v_project_id,
        'Main Dashboard',
        'PAGE',
        1920,
        1080,
        true,
        '#1E1E24',
        '{"grid_size": 10, "snap_to_grid": true, "refresh_rate_ms": 500}'::jsonb
    )
    ON CONFLICT (id) DO UPDATE 
    SET name = EXCLUDED.name
    RETURNING id INTO v_screen_main_id;

    -- Screen 2: Machine Details
    INSERT INTO screens (id, project_id, name, type, width, height, is_startup, background, config)
    VALUES (
        'f0000000-0000-0000-0000-000000000002',
        v_project_id,
        'Machine Details',
        'PAGE',
        1920,
        1080,
        false,
        '#18181B',
        '{"grid_size": 10, "snap_to_grid": true, "refresh_rate_ms": 500}'::jsonb
    )
    ON CONFLICT (id) DO UPDATE 
    SET name = EXCLUDED.name
    RETURNING id INTO v_screen_details_id;

    -- 8. Create Widgets on Main Dashboard
    -- Widget 1: LED widget bound to MotorRunning
    INSERT INTO widgets (id, screen_id, type, name, x, y, width, height, z_index, config)
    VALUES (
        'a1000000-0000-0000-0000-000000000001',
        v_screen_main_id,
        'LED',
        'LED_MotorRunning',
        100.0,
        120.0,
        80.0,
        80.0,
        1,
        '{"label": "Motor Status", "color_on": "#10B981", "color_off": "#374151", "border_color": "#4B5563"}'::jsonb
    )
    ON CONFLICT (id) DO UPDATE 
    SET name = EXCLUDED.name
    RETURNING id INTO v_widget_led_id;

    -- Widget 2: Gauge widget bound to MotorSpeed
    INSERT INTO widgets (id, screen_id, type, name, x, y, width, height, z_index, config)
    VALUES (
        'a1000000-0000-0000-0000-000000000002',
        v_screen_main_id,
        'GAUGE',
        'Gauge_MotorSpeed',
        240.0,
        120.0,
        260.0,
        260.0,
        2,
        '{"title": "Motor Speed", "min": 0, "max": 3000, "unit": "RPM", "needle_color": "#EF4444", "dial_color": "#3B82F6"}'::jsonb
    )
    ON CONFLICT (id) DO UPDATE 
    SET name = EXCLUDED.name
    RETURNING id INTO v_widget_gauge_id;

    -- Widget 3: Text widget bound to ProductionCount
    INSERT INTO widgets (id, screen_id, type, name, x, y, width, height, z_index, config)
    VALUES (
        'a1000000-0000-0000-0000-000000000003',
        v_screen_main_id,
        'TEXT',
        'Text_ProductionCount',
        540.0,
        120.0,
        220.0,
        80.0,
        3,
        '{"font_size": 28, "font_weight": "bold", "color": "#F9FAFB", "prefix": "Total Output: ", "suffix": " pcs"}'::jsonb
    )
    ON CONFLICT (id) DO UPDATE 
    SET name = EXCLUDED.name
    RETURNING id INTO v_widget_text_id;

    -- 9. Widget Bindings
    -- Binding 1: LED -> MotorRunning
    INSERT INTO widget_bindings (widget_id, tag_id, property, binding_type, config)
    VALUES (
        v_widget_led_id,
        v_tag_motor_running_id,
        'value',
        'READ',
        '{"true_value": true, "false_value": false}'::jsonb
    )
    ON CONFLICT (widget_id, property) DO NOTHING;

    -- Binding 2: Gauge -> MotorSpeed
    INSERT INTO widget_bindings (widget_id, tag_id, property, binding_type, config)
    VALUES (
        v_widget_gauge_id,
        v_tag_motor_speed_id,
        'value',
        'READ',
        '{"scale": 1.0, "offset": 0.0}'::jsonb
    )
    ON CONFLICT (widget_id, property) DO NOTHING;

    -- Binding 3: Text -> ProductionCount
    INSERT INTO widget_bindings (widget_id, tag_id, property, binding_type, config)
    VALUES (
        v_widget_text_id,
        v_tag_prod_count_id,
        'value',
        'READ',
        '{"format": "#,##0"}'::jsonb
    )
    ON CONFLICT (widget_id, property) DO NOTHING;

    -- 10. Widget Actions
    -- Action 1: Click on Gauge to Navigate to 'Machine Details' screen
    INSERT INTO widget_actions (widget_id, event, action_type, target, config)
    VALUES (
        v_widget_gauge_id,
        'click',
        'navigate_screen',
        v_screen_details_id::text,
        '{"transition": "slide_left", "preserve_state": true}'::jsonb
    );

    -- Action 2: Click on LED to toggle / write tag (example write_tag action)
    INSERT INTO widget_actions (widget_id, event, action_type, target, config)
    VALUES (
        v_widget_led_id,
        'click',
        'write_tag',
        v_tag_motor_running_id::text,
        '{"value_strategy": "toggle"}'::jsonb
    );

    -- Publication must be set after all design mutations because publication triggers invalidate it.
    UPDATE projects
    SET published_at = CURRENT_TIMESTAMP,
        status = 'RUNNING'
    WHERE id = v_project_id;

END $$;
