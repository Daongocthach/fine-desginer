import { planImportFiles, videoFormatOfUrl } from './project-import-plan';
import { checkVideo } from './project-import-video';
import type { ProjectPackage } from './package.types';

const MP4 = Buffer.concat([
  Buffer.from([0, 0, 0, 0x18]),
  Buffer.from('ftypisom', 'latin1'),
  Buffer.alloc(8),
]);

describe('project import of VIDEO widget media', () => {
  it('keeps the container of video media and re-encodes other media as images', () => {
    const data = {
      assets: [],
      media: [
        {
          url: '/uploads/screens/s1/clip.mp4',
          file: 'media/screens/s1/clip.mp4',
        },
        {
          url: '/uploads/screens/s1/clip.webm',
          file: 'media/screens/s1/clip.webm',
        },
        {
          url: '/uploads/screens/s1/photo.webp',
          file: 'media/screens/s1/photo.webp',
        },
      ],
    } as unknown as ProjectPackage;
    const { urls, writes } = planImportFiles(data, 'p1', '/data/p1');
    expect(urls.get('/uploads/screens/s1/clip.mp4')).toMatch(
      /^\/uploads\/projects\/p1\/imported\/[0-9a-f-]{36}\.mp4$/,
    );
    expect(writes.map((write) => write.video)).toEqual([
      'mp4',
      'webm',
      undefined,
    ]);
    expect(writes[2].path.endsWith('.webp')).toBe(true);
  });

  it('reads the video format from the URL extension only for mp4 and webm', () => {
    expect(videoFormatOfUrl('/uploads/a/B.MP4')).toBe('mp4');
    expect(videoFormatOfUrl('/uploads/a/b.webm')).toBe('webm');
    expect(videoFormatOfUrl('/uploads/a/b.mov')).toBeUndefined();
  });

  it('accepts a video whose bytes match its container, refuses anything else', () => {
    expect(checkVideo(MP4, 'mp4', 'clip.mp4').data).toBe(MP4);
    expect(() => checkVideo(MP4, 'webm', 'clip.webm')).toThrow(
      'clip.webm is not a valid WEBM video',
    );
    expect(() =>
      checkVideo(Buffer.from('<script>'), 'mp4', 'clip.mp4'),
    ).toThrow('clip.mp4 is not a valid MP4 video');
  });
});
