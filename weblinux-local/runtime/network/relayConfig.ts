export interface RelayValidationOptions {
  enableNetworking: boolean;
  networkRelayUri?: string | null;
  allowLocalLoopback?: boolean;
}

export interface RelayValidationResult {
  allowed: boolean;
  uri: string | null;
  isLoopback: boolean;
  reason?: string;
}

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

export function isLoopbackHost(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase();
  return LOOPBACK_HOSTS.has(normalized) || normalized.startsWith('127.');
}

/**
 * Validates guest network relay configuration without ever falling back
 * to an implicit localhost or insecure ws:// remote relay.
 */
export function validateRelayConfig(opts: RelayValidationOptions): RelayValidationResult {
  if (!opts.enableNetworking) {
    return {
      allowed: false,
      uri: null,
      isLoopback: false,
      reason: 'Guest networking is disabled by default',
    };
  }

  const raw = typeof opts.networkRelayUri === 'string' ? opts.networkRelayUri.trim() : '';
  if (!raw) {
    return {
      allowed: false,
      uri: null,
      isLoopback: false,
      reason: 'No explicit network relay URI was provided',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return {
      allowed: false,
      uri: null,
      isLoopback: false,
      reason: `Invalid relay URL: ${raw}`,
    };
  }

  if (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') {
    return {
      allowed: false,
      uri: null,
      isLoopback: false,
      reason: `Unsupported relay protocol "${parsed.protocol}" (expected wss: or explicit local ws:)`,
    };
  }

  if (parsed.username || parsed.password) {
    return {
      allowed: false,
      uri: null,
      isLoopback: false,
      reason: 'Relay URLs must not embed credentials',
    };
  }

  const loopback = isLoopbackHost(parsed.hostname);
  if (loopback) {
    if (!opts.allowLocalLoopback) {
      return {
        allowed: false,
        uri: null,
        isLoopback: true,
        reason: 'Loopback relay requires explicit local relay configuration (allowLocalLoopback)',
      };
    }
    return {
      allowed: true,
      uri: parsed.toString(),
      isLoopback: true,
    };
  }

  // Remote production relays must use secure WebSockets (wss://)
  if (parsed.protocol !== 'wss:') {
    return {
      allowed: false,
      uri: null,
      isLoopback: false,
      reason: 'Remote production relays require secure wss://',
    };
  }

  return {
    allowed: true,
    uri: parsed.toString(),
    isLoopback: false,
  };
}
