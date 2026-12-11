import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  compareVersions,
  getHostPlatformKey,
  parseUpdateManifest,
  type UpdateArtifact,
} from './system-update.utils';

export interface SystemUpdateReport {
  configured: boolean;
  reachable: boolean;
  manifestUrl: string;
  currentVersion: string;
  platform: string;
  hasUpdate: boolean;
  latestVersion?: string;
  releasedAt?: string;
  notes?: string;
  recommendedDownload?: UpdateArtifact;
  downloads: Record<string, UpdateArtifact>;
  checkedAt: string;
  error?: string;
}

@Injectable()
export class SystemUpdateService {
  constructor(private readonly config: ConfigService) {}

  async checkForUpdates(): Promise<SystemUpdateReport> {
    const manifestUrl = String(
      this.config.get<string>('UPDATE_MANIFEST_URL') ?? '',
    ).trim();
    const currentVersion = String(
      this.config.get<string>('APP_VERSION') ?? '0.1.0',
    ).trim();
    const timeoutMs = Number(
      this.config.get<number>('UPDATE_CHECK_TIMEOUT_MS') ?? 5000,
    );
    const platform = getHostPlatformKey();
    const checkedAt = new Date().toISOString();

    if (!manifestUrl) {
      return {
        configured: false,
        reachable: false,
        manifestUrl: '',
        currentVersion,
        platform,
        hasUpdate: false,
        downloads: {},
        checkedAt,
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(manifestUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`.trim());
      }

      const payload: unknown = await response.json();
      const manifest = parseUpdateManifest(payload, manifestUrl);
      const hasUpdate = compareVersions(manifest.latest, currentVersion) > 0;
      const recommendedDownload = manifest.downloads[platform];

      return {
        configured: true,
        reachable: true,
        manifestUrl,
        currentVersion,
        platform,
        hasUpdate,
        latestVersion: manifest.latest,
        releasedAt: manifest.releasedAt,
        notes: manifest.notes,
        recommendedDownload,
        downloads: manifest.downloads,
        checkedAt,
      };
    } catch (error) {
      const message =
        error instanceof Error
          ? error.name === 'AbortError'
            ? `Hết thời gian kết nối (${timeoutMs}ms)`
            : error.message
          : 'Không thể kiểm tra bản cập nhật.';

      return {
        configured: true,
        reachable: false,
        manifestUrl,
        currentVersion,
        platform,
        hasUpdate: false,
        downloads: {},
        checkedAt,
        error: message,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
