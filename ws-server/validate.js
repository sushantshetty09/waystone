/**
 * Input checks for driver pings and dashboard subscriptions.
 * Anything that fails is rejected before it reaches the database.
 */

const TRACKING_RE = /^[A-Z]{2}-[A-Z0-9]{6,20}$/;
const TOKEN_RE = /^[a-f0-9]{32}$/;
const NETWORK_STATES = ["online", "offline"];
const MAX_BUFFER_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_FUTURE_SKEW_MS = 60 * 1000;

function isNumberIn(value, min, max) {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

/**
 * @param {unknown} data
 * @param {number} [now]
 * @returns {{ error: string } | { value: object }}
 */
function validatePing(data, now = Date.now()) {
  if (!data || typeof data !== "object") return { error: "Invalid ping" };
  const { tracking_id, share_token, lat, lng, speed_kmh, heading, network_status, buffered_at } = data;

  if (typeof tracking_id !== "string" || !TRACKING_RE.test(tracking_id)) return { error: "Invalid tracking id" };
  if (typeof share_token !== "string" || !TOKEN_RE.test(share_token)) return { error: "Invalid share token" };
  if (!isNumberIn(lat, -90, 90) || !isNumberIn(lng, -180, 180)) return { error: "Invalid location" };

  const speed = speed_kmh == null ? 0 : speed_kmh;
  if (!isNumberIn(speed, 0, 300)) return { error: "Invalid speed" };
  const bearing = heading == null ? 0 : heading;
  if (!isNumberIn(bearing, 0, 360)) return { error: "Invalid heading" };

  const network = network_status == null ? "online" : network_status;
  if (!NETWORK_STATES.includes(network)) return { error: "Invalid network state" };

  let bufferedIso = null;
  if (buffered_at != null) {
    const time = typeof buffered_at === "string" ? Date.parse(buffered_at) : NaN;
    if (!Number.isFinite(time) || time > now + MAX_FUTURE_SKEW_MS || time < now - MAX_BUFFER_AGE_MS) {
      return { error: "Invalid buffered time" };
    }
    bufferedIso = new Date(time).toISOString();
  }

  return {
    value: {
      tracking_id,
      share_token,
      lat,
      lng,
      speed_kmh: speed,
      heading: bearing,
      network_status: network,
      buffered_at: bufferedIso,
    },
  };
}

/** @returns {string | null} the tracking id if valid, otherwise null */
function validateTrackingId(value) {
  return typeof value === "string" && TRACKING_RE.test(value) ? value : null;
}

module.exports = { validatePing, validateTrackingId };
