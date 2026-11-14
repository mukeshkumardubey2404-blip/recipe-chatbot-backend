// Origins that may open the WebSocket (besides the server's own host).
export const DEFAULT_ALLOWED_ORIGINS = ['http://localhost:5173'];

export function isAllowedOrigin(origin, host, allowed = DEFAULT_ALLOWED_ORIGINS) {
    // Allow non-browser requests (e.g. curl, automated tests)
    if (!origin) return true;

    if (allowed.includes(origin)) return true;

    // Allow connections from the server's own host
    try {
        return new URL(origin).host === host;
    } catch {
        return false;
    }
}

// Allows at most `max` messages per `windowMs` for a single socket.
export function createRateLimiter(max, windowMs) {
    let times = [];

    return function allow(now = Date.now()) {
        times = times.filter((t) => now - t < windowMs);

        if (times.length >= max) return false;

        times.push(now);
        return true;
    };
}