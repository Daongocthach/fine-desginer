import {
  ConflictException,
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

@Injectable()
export class DatabaseCredentialsService implements OnModuleInit {
  private readonly logger = new Logger(DatabaseCredentialsService.name);
  private readonly key: Buffer | null = null;

  constructor(private readonly config: ConfigService) {
    const rawKey = this.config.get<string>(
      'DATABASE_CONNECTIONS_ENCRYPTION_KEY',
    );
    if (rawKey && rawKey.trim()) {
      this.key = Buffer.from(rawKey.trim(), 'base64');
    }
  }

  onModuleInit() {
    if (!this.key) {
      this.logger.warn(
        'DATABASE_CONNECTIONS_ENCRYPTION_KEY is not set; database connections cannot be created or tested',
      );
    }
  }

  assertAvailable(): void {
    if (!this.key) {
      throw new ServiceUnavailableException({
        message:
          'Database connection credentials are not configured on the server',
        code: 'DATABASE_CREDENTIALS_KEY_MISSING',
      });
    }
  }

  encrypt(
    plain: string,
    ids: { projectId: string; connectionId: string },
  ): string {
    this.assertAvailable();
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key!, iv, {
      authTagLength: 16,
    });
    const aad = Buffer.from(
      `fine:project-database-connection:v1:${ids.projectId}:${ids.connectionId}`,
      'utf8',
    );
    cipher.setAAD(aad);
    const encrypted = Buffer.concat([
      cipher.update(plain, 'utf8'),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();

    const payload = Buffer.concat([iv, authTag, encrypted]);
    return payload.toString('base64');
  }

  decrypt(
    row: {
      encryptedPassword: string;
      encryptionVersion: number;
    },
    ids: { projectId: string; connectionId: string },
  ): string {
    this.assertAvailable();
    if (row.encryptionVersion !== 1) {
      this.logger.warn({
        projectId: ids.projectId,
        connectionId: ids.connectionId,
        reason: 'unsupported-encryption-version',
      });
      throw new ConflictException({
        message: 'The saved password cannot be read; enter it again',
        code: 'DATABASE_CREDENTIALS_UNREADABLE',
      });
    }

    const payload = Buffer.from(row.encryptedPassword, 'base64');
    if (payload.length < 28) {
      this.logger.warn({
        projectId: ids.projectId,
        connectionId: ids.connectionId,
        reason: 'payload-too-short',
      });
      throw new ConflictException({
        message: 'The saved password cannot be read; enter it again',
        code: 'DATABASE_CREDENTIALS_UNREADABLE',
      });
    }

    const iv = payload.subarray(0, 12);
    const authTag = payload.subarray(12, 28);
    const ciphertext = payload.subarray(28);

    try {
      const decipher = createDecipheriv('aes-256-gcm', this.key!, iv, {
        authTagLength: 16,
      });
      const aad = Buffer.from(
        `fine:project-database-connection:v1:${ids.projectId}:${ids.connectionId}`,
        'utf8',
      );
      decipher.setAAD(aad);
      decipher.setAuthTag(authTag);
      const decrypted = Buffer.concat([
        decipher.update(ciphertext),
        decipher.final(),
      ]);
      return decrypted.toString('utf8');
    } catch {
      this.logger.warn({
        projectId: ids.projectId,
        connectionId: ids.connectionId,
        reason: 'decrypt-failed',
      });
      throw new ConflictException({
        message: 'The saved password cannot be read; enter it again',
        code: 'DATABASE_CREDENTIALS_UNREADABLE',
      });
    }
  }
}
