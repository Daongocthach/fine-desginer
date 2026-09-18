import { SetMetadata } from '@nestjs/common';
import { ProjectPermission } from '../enums/project-permission.enum';

export type ProjectResource =
  | 'project'
  | 'projectMember'
  | 'gateway'
  | 'datasource'
  | 'tag'
  | 'screen'
  | 'widget'
  | 'widgetBinding'
  | 'widgetAction';

export interface ProjectAccessMetadata {
  permission: ProjectPermission;
  resource: ProjectResource;
}

export const PROJECT_ACCESS_KEY = 'projectAccess';
export const ProjectAccess = (
  permission: ProjectPermission,
  resource: ProjectResource,
) => SetMetadata(PROJECT_ACCESS_KEY, { permission, resource });
