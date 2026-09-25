# Requirements Document

## Introduction

This specification covers two separate outcomes in FINE Designer. The feature outcome enables authorized project members to connect to an OPC UA Datasource, browse and read Variable Nodes beneath the Objects Folder, and create Tag Variables from the returned OPC UA data. The defect outcome diagnoses and corrects the existing Internal Server Error from the Projects Page without coupling the correction to OPC UA tag import.

The requirements preserve the current contracts: OPC UA browsing starts at `ns=0;i=85`, browsing and reading require VIEW permission, tag creation requires EDIT permission, Tag Variable identity is unique by Datasource and OPC UA NodeId, and the Project List API returns project membership, counts, default-screen, publication, and access information.

## Glossary

- **FINE Designer System**: The combined React frontend, NestJS backend, and PostgreSQL persistence used by FINE Designer.
- **Authenticated User**: A user whose request passes the existing access-token authentication flow.
- **Project**: A FINE Designer workspace owned by one user and optionally shared through project membership.
- **Project Permission**: The existing project-level VIEW, EDIT, or ADMIN authorization assigned to a user.
- **Projects Page**: The authenticated frontend route that requests and displays the Project List.
- **Project List API**: The authenticated `GET /api/projects` operation.
- **OPC UA**: Open Platform Communications Unified Architecture, the industrial communication protocol used by the Datasource.
- **OPC UA Datasource**: A Datasource whose normalized type is `OPC_UA` and whose configuration identifies an allowed `opc.tcp://` endpoint and supported authentication and security settings.
- **OPC UA Session**: A connection established from an OPC UA Datasource configuration for testing, browsing, or reading.
- **Objects Folder**: The standard OPC UA Objects node identified by NodeId `ns=0;i=85`.
- **NodeId**: The OPC UA identifier of an Object Node or Variable Node, stored as both `externalId` and `address` for an imported Tag Variable.
- **Object Node**: A browsable OPC UA node that can contain descendant nodes.
- **Variable Node**: An OPC UA node that exposes a value and access metadata.
- **Browse Response**: The returned node collection containing NodeId, browse name, display name, node class, data type, access capabilities, child indication, and browse path.
- **Read Result**: A returned Variable Node value containing NodeId, serializable value, quality, and timestamp.
- **Tag Variable**: A persisted FINE Designer Tag created from an OPC UA Variable Node.
- **Custom Tag Name**: An optional user-supplied display name for a Tag Variable.
- **Response-Derived Name**: A Tag Variable name resolved from the OPC UA display name, then the browse name without a namespace prefix, then the NodeId.
- **Duplicate NodeId Conflict**: An attempt to create more than one Tag Variable with the same NodeId in the same Datasource.
- **Supported Database Schema**: The runtime PostgreSQL schema represented by the current Prisma schema and ordered project migrations.
- **Internal Server Error**: An HTTP 500 response produced when the Project List API fails unexpectedly.

## Requirements

### Feature Requirements: OPC UA Browse, Read, and Tag Creation

### Requirement 1: Establish an OPC UA Session

**User Story:** As a project member, I want to connect to an OPC UA Datasource, so that I can inspect live industrial data associated with my Project.

#### Acceptance Criteria

1. WHEN an Authenticated User with VIEW Project Permission requests an OPC UA connection test, THE FINE Designer System SHALL establish an OPC UA Session from the selected OPC UA Datasource configuration.
2. WHEN an OPC UA connection test succeeds, THE FINE Designer System SHALL return a connected result that identifies the Datasource, normalized type, connection status, check timestamp, and current Tag Variable count.
3. IF the selected Datasource does not exist, THEN THE FINE Designer System SHALL return a not-found error.
4. IF the configured endpoint is not an allowed `opc.tcp://` endpoint, THEN THE FINE Designer System SHALL return a validation error.
5. IF the OPC UA Session cannot be established, THEN THE FINE Designer System SHALL return a failed connection result without exposing configured credentials.
6. IF an Authenticated User lacks VIEW Project Permission for the selected Datasource, THEN THE FINE Designer System SHALL reject the connection test according to the existing project-access rules.

### Requirement 2: Browse Nodes Beneath the Objects Folder

**User Story:** As a project member, I want to browse Object Nodes and Variable Nodes beneath the Objects Folder, so that I can locate the OPC UA data to import.

#### Acceptance Criteria

1. WHEN an Authenticated User with VIEW Project Permission starts browsing without a parent NodeId, THE FINE Designer System SHALL browse the direct children of the Objects Folder.
2. WHEN an Authenticated User requests a specific Object Node, THE FINE Designer System SHALL return the direct children of the specified Object Node.
3. WHERE recursive browsing is requested, THE FINE Designer System SHALL return descendant nodes beneath the selected Object Node.
4. WHEN a Browse Response is returned, THE FINE Designer System SHALL provide each node's NodeId, browse name, display name, node class, data type metadata, read capability, write capability, child indication, and browse path.
5. WHILE recursive browsing exceeds 500 returned nodes or 20 traversal levels, THE FINE Designer System SHALL mark the Browse Response as truncated.
6. WHEN a Browse Response is marked as truncated, THE FINE Designer System SHALL inform the user to browse a narrower Object Node.
7. IF the supplied parent NodeId is invalid, THEN THE FINE Designer System SHALL return a validation error that identifies the invalid NodeId.
8. IF the selected Datasource type is not `OPC_UA`, THEN THE FINE Designer System SHALL return a validation error for the browse request.
9. IF the OPC UA browse operation fails, THEN THE FINE Designer System SHALL display the normalized browse error and leave the node list in a non-loading state.
10. IF an Authenticated User lacks VIEW Project Permission for the selected Datasource, THEN THE FINE Designer System SHALL reject the browse request according to the existing project-access rules.

### Requirement 3: Read OPC UA Variable Data

**User Story:** As a project member, I want to read Variable Node values beneath the Objects Folder, so that I can verify OPC UA data before and after creating Tag Variables.

#### Acceptance Criteria

1. WHEN an Authenticated User with VIEW Project Permission requests values for readable Variable Nodes returned by browsing, THE FINE Designer System SHALL read the requested Variable Node NodeIds through an OPC UA Session.
2. WHEN a Variable Node read succeeds, THE FINE Designer System SHALL return a Read Result containing the NodeId, serializable value, OPC UA quality, and source or server timestamp.
3. WHEN an Authenticated User requests a snapshot for an OPC UA Datasource with persisted Tag Variables, THE FINE Designer System SHALL read each persisted Tag Variable address from the OPC UA server.
4. WHEN an OPC UA snapshot succeeds, THE FINE Designer System SHALL associate each Read Result with the corresponding Tag Variable identifier, external identifier, name, address, data type, and unit.
5. IF the OPC UA read operation fails, THEN THE FINE Designer System SHALL return a normalized error and close the OPC UA Session resources.
6. IF an Authenticated User lacks VIEW Project Permission for the selected Datasource, THEN THE FINE Designer System SHALL reject the read request according to the existing project-access rules.

### Requirement 4: Create a Tag Variable from One Variable Node

**User Story:** As a project editor, I want to create a Tag Variable from a browsed OPC UA Variable Node, so that the Variable Node can be used in the Project.

#### Acceptance Criteria

1. WHEN an Authenticated User with EDIT Project Permission selects a readable or writable Variable Node, THE FINE Designer System SHALL allow creation of a Tag Variable from the selected Variable Node.
2. WHEN a Tag Variable is created from a Variable Node, THE FINE Designer System SHALL store the Variable Node NodeId as the Tag Variable external identifier.
3. WHEN a Tag Variable is created from a Variable Node, THE FINE Designer System SHALL store the Variable Node NodeId as the Tag Variable address.
4. WHEN a Tag Variable is created from a Variable Node, THE FINE Designer System SHALL map the returned OPC UA data type and access capabilities to the Tag Variable data type and access fields.
5. WHEN a Tag Variable is created from a Variable Node, THE FINE Designer System SHALL preserve the returned browse name, display name, node class, data type NodeId, and browse path as Tag Variable metadata.
6. WHEN a non-blank Custom Tag Name is supplied, THE FINE Designer System SHALL trim and use the Custom Tag Name up to the existing 150-character limit.
7. WHEN a Custom Tag Name is omitted or blank, THE FINE Designer System SHALL use the Response-Derived Name up to the existing 150-character limit.
8. IF the selected Variable Node has neither read nor write capability, THEN THE FINE Designer System SHALL keep Tag Variable creation unavailable for the selected Variable Node.
9. IF the selected Datasource does not belong to the supplied Project, THEN THE FINE Designer System SHALL reject Tag Variable creation with a validation error.
10. IF an Authenticated User lacks EDIT Project Permission, THEN THE FINE Designer System SHALL reject Tag Variable creation according to the existing project-access rules.

### Requirement 5: Create Multiple Tag Variables

**User Story:** As a project editor, I want to create Tag Variables from multiple descendants of an Object Node, so that I can import an OPC UA data group in one operation.

#### Acceptance Criteria

1. WHERE recursive import is selected, THE FINE Designer System SHALL make readable or writable Variable Nodes in the Browse Response selectable for bulk creation.
2. WHEN an Authenticated User with EDIT Project Permission submits between 1 and 500 selected Variable Nodes, THE FINE Designer System SHALL create the corresponding Tag Variables in one bulk operation.
3. WHEN bulk creation omits Custom Tag Names, THE FINE Designer System SHALL assign each Tag Variable the Response-Derived Name for the corresponding Variable Node.
4. WHEN bulk creation succeeds, THE FINE Designer System SHALL return every created Tag Variable.
5. IF any Tag Variable in a bulk operation fails persistence, THEN THE FINE Designer System SHALL roll back the Tag Variables created by that bulk operation.
6. IF a bulk request contains zero Tag Variables or more than 500 Tag Variables, THEN THE FINE Designer System SHALL return a validation error.
7. WHEN single or bulk creation succeeds, THE FINE Designer System SHALL refresh cached Project, Datasource, and Project Tag data.

### Requirement 6: Handle Duplicate Identifiers and Names

**User Story:** As a project editor, I want deterministic duplicate handling, so that OPC UA imports do not create ambiguous records.

#### Acceptance Criteria

1. IF a Tag Variable with the same NodeId already exists in the selected Datasource, THEN THE FINE Designer System SHALL reject the new Tag Variable with a Duplicate NodeId Conflict.
2. IF any item in a bulk request causes a Duplicate NodeId Conflict, THEN THE FINE Designer System SHALL reject the bulk operation without persisting a subset of the requested Tag Variables.
3. WHEN two Variable Nodes have different NodeIds in the same Datasource and resolve to the same Tag Variable name, THE FINE Designer System SHALL permit both Tag Variables because the current uniqueness contract applies to Datasource and NodeId rather than Tag Variable name.
4. WHEN the same NodeId exists in different Datasources, THE FINE Designer System SHALL permit one Tag Variable for the NodeId in each Datasource.

## Defect Requirements: Projects Page Internal Server Error

### Requirement 7: Diagnose the Project List Failure

**User Story:** As a maintainer, I want the current Projects Page failure diagnosed from the complete request path, so that the correction addresses the root cause instead of hiding the error.

#### Acceptance Criteria

1. WHEN the current Internal Server Error is reproduced, THE FINE Designer System SHALL identify the failing operation across the Projects Page, Project List API, project query, Prisma mapping, and Supported Database Schema boundary.
2. WHEN the root cause is identified, THE FINE Designer System SHALL preserve the existing Project List API response contract unless the root cause proves that the contract is internally inconsistent.
3. IF the deployed database lacks a migration required by the Supported Database Schema, THEN THE FINE Designer System SHALL resolve the schema mismatch through the existing ordered migration path.
4. IF the Project List API encounters an unexpected server failure after correction, THEN THE FINE Designer System SHALL return the existing normalized server-error response without exposing database details to the Projects Page.

### Requirement 8: Restore Project Listing

**User Story:** As an authenticated user, I want the Projects Page to load my accessible Projects, so that I can continue project work.

#### Acceptance Criteria

1. WHEN an Authenticated User with the ADMIN role opens the Projects Page, THE FINE Designer System SHALL return all Projects ordered by descending update time.
2. WHEN an Authenticated User without the ADMIN role opens the Projects Page, THE FINE Designer System SHALL return only Projects containing a membership for the Authenticated User.
3. WHEN the Project List API returns a Project, THE FINE Designer System SHALL include owner information, member information, member count, gateway count, screen count, aggregated Tag Variable count, default screen identifier, publication timestamp, and effective Project Permission.
4. WHEN a Project contains no gateways, datasources, Tag Variables, screens, or additional members, THE FINE Designer System SHALL return numeric zero counts and a null default screen identifier where applicable.
5. WHEN accessible Projects exist under the Supported Database Schema, THE FINE Designer System SHALL complete the Project List API request without an Internal Server Error.
6. WHEN the Project List API succeeds, THE FINE Designer System SHALL render the returned Projects on the Projects Page.
7. IF the Project List API request fails, THEN THE FINE Designer System SHALL display the normalized error in an alert and leave the Projects Page in a non-loading state.
8. WHEN the user retries a failed Project List API request, THE FINE Designer System SHALL replace the displayed list with the successful response.

### Requirement 9: Keep the Defect Correction Independent

**User Story:** As a maintainer, I want the Projects Page correction isolated from OPC UA import behavior, so that either outcome can be verified independently.

#### Acceptance Criteria

1. THE FINE Designer System SHALL restore the Project List API independently of OPC UA endpoint availability.
2. WHEN no OPC UA Datasource exists in a Project, THE FINE Designer System SHALL return the Project through the Project List API with an aggregated Tag Variable count derived from persisted relations.
3. IF an OPC UA endpoint is unavailable, THEN THE FINE Designer System SHALL preserve Project List API access to persisted Project metadata.
