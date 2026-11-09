/** Drivers a site can switch off with ENABLED_DRIVERS; the others always run. */
export const OPTIONAL_DRIVER_IDS = ['opcua', 'modbus', 'mqtt', 'http'] as const;
export type OptionalDriverId = (typeof OPTIONAL_DRIVER_IDS)[number];
