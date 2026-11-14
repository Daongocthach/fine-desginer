import {
  MAX_VIDEO_SIZE,
  videoFormatOf,
  type VideoFormat,
} from '../screens/screen-videos.service';
import { packageError } from './package-zip';

/**
 * Same policy as video uploads: at most MAX_VIDEO_SIZE, and the first bytes
 * must be the container the file name says. Stored as is.
 */
export function checkVideo(
  input: Buffer,
  format: VideoFormat,
  name: string,
): { data: Buffer; width?: number; height?: number } {
  if (input.length > MAX_VIDEO_SIZE)
    throw packageError(`${name} is too large`, 'PACKAGE_INVALID_DATA');
  if (videoFormatOf(input) !== format)
    throw packageError(
      `${name} is not a valid ${format.toUpperCase()} video`,
      'PACKAGE_INVALID_DATA',
    );
  return { data: input };
}
