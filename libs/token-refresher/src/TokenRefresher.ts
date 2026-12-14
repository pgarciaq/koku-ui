const DEFAULT_BUFFER_SEC = 60;
const FALLBACK_TTL_SEC = 300;

// From Node.js docs: "When delay is larger than 2147483647 or less than 1, the delay will be set to 1."
const MAX_TIMEOUT_MS = 2_147_483_647;

// #1063: an unreachable Keycloak endpoint used to be retried every 30s forever.
// Retries now back off exponentially so a dev machine coming out of suspend does
// not hammer the endpoint.
const RETRY_BASE_MS = 1_000;
const RETRY_MAX_MS = 60_000;

export type TokenRefresherStatus = 'idle' | 'ok' | 'degraded';

export interface TokenRefresherOptions {
  fetchToken: () => Promise<string>;
  fallbackToken?: string;
  refreshBufferSec?: number;
  logger?: (msg: string) => void;
}

interface CachedToken {
  value: string;
  exp: number;
}

function parseJwtExp(token: string): number {
  try {
    const payload = token.split('.')[1];
    if (!payload) {
      return 0;
    }
    const padded = payload + '='.repeat((4 - (payload.length % 4)) % 4);
    const decoded = JSON.parse(Buffer.from(padded, 'base64url').toString());
    return typeof decoded.exp === 'number' ? decoded.exp : 0;
  } catch {
    return 0;
  }
}

export class TokenRefresher {
  private fetchToken: () => Promise<string>;
  private fallbackToken: string;
  private bufferSec: number;
  private log: (msg: string) => void;

  private cache: CachedToken | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  // #1213: whether the pending timer is a backoff retry (a failed refresh) as
  // opposed to the scheduled refresh of a healthy token. The `token` getter
  // must leave the retry to that timer.
  private timerIsRetry = false;
  private refreshPromise: Promise<string> | null = null;
  private started = false;
  private state: TokenRefresherStatus = 'idle';
  private retryAttempt = 0;

  constructor(options: TokenRefresherOptions) {
    this.fetchToken = options.fetchToken;
    this.fallbackToken = options.fallbackToken ?? '';
    this.bufferSec = options.refreshBufferSec ?? DEFAULT_BUFFER_SEC;
    // eslint-disable-next-line no-console
    this.log = options.logger ?? console.log;
  }

  get token(): string {
    if (this.cache && !this.isExpiringSoon()) {
      return this.cache.value;
    }
    // #1213: while a failed refresh is in backoff, the timer owns the retry.
    // Every proxied request reads this getter, so starting a refresh here made
    // the advertised 1s/2s/4s backoff hold only until the next request: an
    // unreachable Keycloak got one attempt per request.
    if (!this.isBackingOff()) {
      this.triggerRefresh();
    }
    return this.cache?.value ?? this.fallbackToken;
  }

  /** `degraded` means the last refresh failed and requests are on a stale token. */
  get status(): TokenRefresherStatus {
    return this.state;
  }

  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;

    if (this.fallbackToken) {
      const exp = parseJwtExp(this.fallbackToken);
      if (exp > 0) {
        this.cache = { value: this.fallbackToken, exp };
      }
    }

    this.triggerRefresh();
  }

  stop(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.timerIsRetry = false;
    this.cache = null;
    this.refreshPromise = null;
    this.started = false;
    this.state = 'idle';
    this.retryAttempt = 0;
  }

  private isExpiringSoon(): boolean {
    if (!this.cache) {
      return true;
    }
    return Math.floor(Date.now() / 1000) >= this.cache.exp - this.bufferSec;
  }

  /** A retry timer is pending: the backoff window is open. */
  private isBackingOff(): boolean {
    return this.timer !== null && this.timerIsRetry;
  }

  private triggerRefresh(): void {
    if (this.refreshPromise) {
      return;
    }

    this.refreshPromise = this.fetchToken()
      .then(token => {
        const wasDegraded = this.state === 'degraded';
        const exp = parseJwtExp(token);
        const effectiveExp = exp > 0 ? exp : Math.floor(Date.now() / 1000) + FALLBACK_TTL_SEC;
        this.cache = { value: token, exp: effectiveExp };
        this.state = 'ok';
        this.retryAttempt = 0;

        const ttl = effectiveExp - Math.floor(Date.now() / 1000);
        this.log(
          wasDegraded
            ? `[token-refresher] Token refresh recovered, expires in ${ttl}s`
            : `[token-refresher] Token refreshed, expires in ${ttl}s`
        );

        this.scheduleNext(effectiveExp);
        return token;
      })
      .catch(err => {
        this.state = 'degraded';
        this.retryAttempt += 1;
        const delay = this.retryDelayMs();
        this.log(
          `[token-refresher] Refresh failed: ${(err as Error).message}; ` +
            `retrying in ${Math.round(delay / 1000)}s (attempt ${this.retryAttempt})`
        );
        this.scheduleRetry(delay);
        return this.cache?.value ?? this.fallbackToken;
      })
      .finally(() => {
        this.refreshPromise = null;
      });
  }

  private retryDelayMs(): number {
    return Math.min(RETRY_BASE_MS * 2 ** (this.retryAttempt - 1), RETRY_MAX_MS);
  }

  private scheduleNext(exp: number): void {
    if (this.timer) {
      clearTimeout(this.timer);
    }
    this.timerIsRetry = false;
    const delay = Math.min(Math.max((exp - this.bufferSec - Math.floor(Date.now() / 1000)) * 1000, 0), MAX_TIMEOUT_MS);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.triggerRefresh();
    }, delay);
  }

  private scheduleRetry(delayMs: number): void {
    if (this.timer) {
      clearTimeout(this.timer);
    }
    // The flag is set while the timer is pending and cleared the moment it
    // fires, so `token` reads are gated for exactly the backoff window.
    this.timerIsRetry = true;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.timerIsRetry = false;
      this.triggerRefresh();
    }, delayMs);
  }
}
