import { SetMetadata } from '@nestjs/common';
import { ProjectPermission } from '../enums/project-permission.enum';
export type ProjectResource =
  | 'project'
  | 'projectMember'
  | 'tag'
  | 'screen'
  | 'widget'
  | 'widgetBinding'
  | 'widgetAction';
export interface ProjectAccessOptions {
  /** Also admits members flagged `canManageMembers` (not read-only accounts). */
  allowMemberManagers?: boolean;
}
export interface ProjectAccessMetadata extends ProjectAccessOptions {
  permission: ProjectPermission;
  resource: ProjectResource;
}
export const PROJECT_ACCESS_KEY = 'projectAccess';
export const ProjectAccess = (
  permission: ProjectPermission,
  resource: ProjectResource,
  options: ProjectAccessOptions = {},
) => SetMetadata(PROJECT_ACCESS_KEY, { permission, resource, ...options });
