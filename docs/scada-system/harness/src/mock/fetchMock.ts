import { mockFixtures } from './fixtures';

export { mockFixtures };

if (typeof window !== 'undefined') {
  const origFetch = window.fetch;
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

    if (url.includes('/api/auth/me')) {
      return new Response(JSON.stringify(mockFixtures.authUser), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/api/auth/login')) {
      return new Response(JSON.stringify({ accessToken: 'fake-harness-jwt-token', user: mockFixtures.authUser }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/api/auth/logout')) {
      return new Response(JSON.stringify({ status: 'ok' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/api/aluminium-casting/realtime')) {
      return new Response(JSON.stringify(mockFixtures.aluminiumRealtime), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/api/device-molds')) {
      return new Response(JSON.stringify(mockFixtures.deviceMolds), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/api/sandcore/product-temperature-configs')) {
      return new Response(JSON.stringify(mockFixtures.sandcoreTemperatureConfigs), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/api/sandcore/products')) {
      return new Response(JSON.stringify(mockFixtures.sandcoreProducts), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/api/sandcore/running-products')) {
      return new Response(JSON.stringify(mockFixtures.sandcoreRunningProducts), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/api/sandcore/realtime')) {
      return new Response(JSON.stringify(mockFixtures.sandcoreRealtime), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/api/security/users')) {
      return new Response(JSON.stringify(mockFixtures.securityUsers), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/api/security/roles')) {
      return new Response(JSON.stringify(mockFixtures.securityRoles), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return origFetch(input, init);
  };

  class MockWebSocket {
    url: string;
    readyState = 1; // OPEN
    onopen: ((ev: any) => any) | null = null;
    onclose: ((ev: any) => any) | null = null;
    onmessage: ((ev: any) => any) | null = null;
    onerror: ((ev: any) => any) | null = null;

    constructor(url: string) {
      this.url = url;
      setTimeout(() => {
        this.onopen?.({ type: 'open' });
      }, 10);
    }

    close() {
      this.readyState = 3; // CLOSED
      this.onclose?.({ wasClean: true, code: 1000, reason: 'Normal closure' });
    }

    send(_data: any) {}
  }

  (window as any).WebSocket = MockWebSocket;
}
