import { BadRequestException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { formatIssues, TransactionError, type Issue } from '../../hmi-core';

/** 400 with the structured issue list, so clients can show each problem. */
export function invalid(
  message: string,
  issues: Issue[] = [],
): BadRequestException {
  const errors = issues
    .filter((issue) => issue.severity === 'error')
    .slice(0, 50);
  return new BadRequestException({
    message: errors.length ? `${message}: ${formatIssues(errors, 5)}` : message,
    code: 'HMI_VALIDATION',
    issues: errors,
  });
}

export function fromTransactionError(error: unknown): BadRequestException {
  if (error instanceof TransactionError) {
    return invalid(error.message, error.issues);
  }
  throw error;
}

export function checksum(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

export function json<T>(value: unknown): T {
  return value as T;
}
