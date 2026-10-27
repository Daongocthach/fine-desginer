/**
 * Jest factory for `node-opcua`.
 *
 * node-opcua ships ESM-only transitive packages (hexy, node-opcua-transport, ...) that Jest
 * cannot load in CommonJS mode. Modbus specs import services that merely reference the OPC UA
 * client, so they never need the real library. Usage in a spec:
 *
 *   jest.mock('node-opcua', () => jest.requireActual<typeof import('./testing/node-opcua.mock')>('./testing/node-opcua.mock').createNodeOpcuaMock())
 */
export function createNodeOpcuaMock(): unknown {
  const anything: unknown = new Proxy(function stub() {}, {
    get: (_target, property) =>
      property === 'then' || property === '__esModule' ? undefined : anything,
    apply: () => anything,
    construct: () => ({}),
  });
  return anything;
}
