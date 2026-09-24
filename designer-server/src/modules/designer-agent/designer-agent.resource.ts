export const DESIGN_AGENT_PROTOCOL_VERSION = '1.0';

export const DESIGN_AGENT_INSTRUCTIONS = [
  'Return one JSON object that matches outputSchema. Do not wrap JSON in markdown.',
  'The widgets array is the complete desired screen document, not a partial patch.',
  'Preserve IDs of existing widgets that remain in the design.',
  'Use only active widget types from widgetDefinitions.',
  'Keep widgets inside the screen bounds unless the user explicitly requests overflow.',
  'Use tag IDs from tags for bindings. Never invent tag IDs.',
  'Use unique UUIDs for new widget IDs when parent-child relationships are required; otherwise IDs may be omitted.',
  'Prefer readable spacing, alignment, and z-index ordering suitable for an industrial HMI.',
] as const;

export const DESIGN_AGENT_OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['assistantMessage', 'design'],
  properties: {
    assistantMessage: {
      type: 'string',
      description: 'Short explanation of the proposed design changes.',
    },
    design: {
      type: 'object',
      additionalProperties: false,
      required: ['widgets'],
      properties: {
        screen: {
          type: 'object',
          additionalProperties: false,
          properties: {
            name: { type: 'string', minLength: 1, maxLength: 150 },
            description: { type: 'string', maxLength: 1000 },
            type: { type: 'string', enum: ['PAGE', 'POPUP'] },
            width: { type: 'integer', minimum: 1, maximum: 16384 },
            height: { type: 'integer', minimum: 1, maximum: 16384 },
            isStartup: { type: 'boolean' },
            background: { type: 'string', maxLength: 100 },
            config: { type: 'object' },
          },
        },
        widgets: {
          type: 'array',
          maxItems: 1000,
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['name', 'type'],
            properties: {
              id: { type: 'string', format: 'uuid' },
              name: { type: 'string', minLength: 1, maxLength: 200 },
              type: { type: 'string', minLength: 1, maxLength: 100 },
              parentWidgetId: { type: ['string', 'null'], format: 'uuid' },
              position: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  x: { type: 'number' },
                  y: { type: 'number' },
                  width: { type: 'number', minimum: 1 },
                  height: { type: 'number', minimum: 1 },
                  rotation: { type: 'number' },
                  zIndex: { type: 'integer' },
                },
              },
              visible: { type: 'boolean' },
              locked: { type: 'boolean' },
              config: { type: 'object' },
              bindings: {
                type: 'array',
                items: {
                  type: 'object',
                  additionalProperties: false,
                  required: ['tagId', 'property'],
                  properties: {
                    id: { type: 'string', format: 'uuid' },
                    tagId: { type: 'string', format: 'uuid' },
                    property: { type: 'string', minLength: 1, maxLength: 100 },
                    bindingType: {
                      type: 'string',
                      enum: ['READ', 'WRITE', 'TWO_WAY'],
                    },
                    config: { type: 'object' },
                    expression: { type: 'string', maxLength: 1000 },
                  },
                },
              },
              actions: {
                type: 'array',
                items: {
                  type: 'object',
                  additionalProperties: false,
                  required: ['event', 'action'],
                  properties: {
                    id: { type: 'string', format: 'uuid' },
                    event: { type: 'string', minLength: 1, maxLength: 100 },
                    action: { type: 'string', minLength: 1, maxLength: 100 },
                    target: { type: ['string', 'null'], maxLength: 255 },
                    config: { type: 'object' },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
} as const;
