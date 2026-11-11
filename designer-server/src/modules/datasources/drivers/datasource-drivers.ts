import { Inject, Injectable, Optional } from '@nestjs/common';
import type { InternalVariableStore } from '../internal/internal-variable-store.service';
import type { ModbusClientService } from '../modbus/modbus-client.service';
import type { ModbusService } from '../modbus/modbus.service';
import type { MqttClientService } from '../mqtt/mqtt-client.service';
import type { OpcUaClientService } from '../opc-ua-client.service';
import type { DatasourceDriver } from './datasource-driver';
import { OPTIONAL_DRIVER_IDS } from './driver-ids';
import { InternalDriver, SimulatorDriver } from './local.drivers';
import { ModbusDriver } from './modbus.driver';
import { MqttDriver } from './mqtt.driver';
import { OpcUaDriver } from './opc-ua.driver';
import { DatabaseQueryDriver } from './database-query.driver';
import { HttpApiDriver, type HttpApiTokens } from './http-api.driver';
import type { HttpApiClient } from '../http-api/http-api.client';
import type { DatabaseQueryService } from '../../database-connections/query/database-query.service';

/** Injection token of the clients the drivers use (see DatasourcesModule). */
export const DRIVER_CLIENTS = Symbol('DRIVER_CLIENTS');

/** Clients the drivers use; a missing one disables what needs it. */
export interface DriverClients {
  http?: HttpApiClient;
  httpTokens?: HttpApiTokens;
  database?: DatabaseQueryService;
  opcUa?: OpcUaClientService;
  opcUaSubscriptions?: boolean;
  modbus?: ModbusClientService;
  modbusService?: ModbusService;
  mqtt?: MqttClientService;
  variables?: InternalVariableStore;
  /** Optional drivers that run; all when undefined. */
  enabled?: readonly string[];
}

/**
 * The protocol drivers, by datasource type. One instance is provided by
 * DatasourcesModule; services constructed without it (unit tests) build their
 * own from the clients they were given. Drivers hold no connections of their
 * own (the client services pool them).
 */
@Injectable()
export class DatasourceDrivers {
  private readonly byType = new Map<string, DatasourceDriver>();
  /** Types of drivers this site switched off. */
  private readonly disabledTypes = new Set<string>();

  constructor(@Optional() @Inject(DRIVER_CLIENTS) clients: DriverClients = {}) {
    const drivers: DatasourceDriver[] = [
      new OpcUaDriver(clients.opcUa, clients.opcUaSubscriptions),
      new ModbusDriver(clients.modbus, clients.modbusService),
      new MqttDriver(clients.mqtt),
      new InternalDriver(clients.variables),
      new SimulatorDriver(),
      new DatabaseQueryDriver(clients.database),
      new HttpApiDriver(clients.http, clients.httpTokens),
    ];
    const enabled = clients.enabled && new Set(clients.enabled);
    for (const driver of drivers) {
      const off =
        enabled &&
        (OPTIONAL_DRIVER_IDS as readonly string[]).includes(driver.id) &&
        !enabled.has(driver.id);
      for (const type of driver.types) {
        if (off) this.disabledTypes.add(type);
        else this.byType.set(type, driver);
      }
    }
  }

  /** Driver of a datasource type (any case); undefined when unknown or switched off. */
  for(type: string): DatasourceDriver | undefined {
    return this.byType.get(type.trim().toUpperCase());
  }

  /** The type belongs to a driver this site switched off (ENABLED_DRIVERS). */
  isDisabled(type: string): boolean {
    return this.disabledTypes.has(type.trim().toUpperCase());
  }

  all(): DatasourceDriver[] {
    return [...new Set(this.byType.values())];
  }
}

/**
 * Drivers without clients, for what needs no connection: value keys, tag
 * validation, the list of collected types.
 */
export const STATIC_DRIVERS = new DatasourceDrivers();
