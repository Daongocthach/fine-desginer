import { GoneException } from '@nestjs/common';

/**
 * Widgets, bindings and actions are a derived projection of ScreenDocuments.
 * Writing them directly would create a second, diverging source of truth.
 */
export function legacyWriteGone(): GoneException {
  return new GoneException({
    message:
      'Widgets are edited through the screen document (PUT /api/screens/:id/document)',
    code: 'LEGACY_WIDGET_WRITE_REMOVED',
  });
}
