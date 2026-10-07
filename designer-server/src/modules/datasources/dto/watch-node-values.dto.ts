import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

/** Most nodes one browser connection may watch at once (the rows in view). */
export const NODE_WS_MAX_NODES = 500;

/**
 * `{type:'watch', id, projectId, datasourceId, nodeIds}` on the node value
 * socket: replaces the watched nodes of the connection, which must belong to
 * `projectId`. An empty list keeps the
 * connection open without watching anything.
 */
export class WatchNodeValuesDto {
  /** Chosen by the client; echoed in `values` and `error` messages. */
  @IsInt()
  @Min(0)
  id: number;

  /** Project owning the connection; the user must be a member. */
  @IsUUID()
  projectId: string;
  @IsUUID()
  datasourceId: string;

  @IsArray()
  @ArrayMaxSize(NODE_WS_MAX_NODES)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(512, { each: true })
  nodeIds: string[];
}
