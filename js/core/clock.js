// Shared clock. Deadlines (like the end of voting) are stored as timestamps in the table,
// so every device counts down to the same moment. With a LAN server, now() follows the
// server's clock, which corrects for devices whose clocks are slightly off.

let offsetMs = 0;

export const now = () => Date.now() + offsetMs;

export function syncWithServerTime(serverTime) {
  if (Number.isFinite(serverTime)) offsetMs = serverTime - Date.now();
}

/** 107 -> "1:47" */
export const formatClock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
