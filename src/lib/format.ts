// Turns numbers into short texts for the dashboard and the admin panel.

// Example: 7000 millionths of a dollar becomes "$0.007".
export function formatCost(costMicros: number): string {
  const dollars = costMicros / 1_000_000;
  if (costMicros > 0 && dollars < 0.001) {
    return "under $0.001";
  }
  // Amounts below one cent need a third digit, or they would all look like $0.00.
  const digits = costMicros > 0 && dollars < 0.01 ? 3 : 2;
  return "$" + dollars.toFixed(digits);
}

// For the steps of the agent. Example: 1240 milliseconds becomes "1.2 s".
export function formatMilliseconds(ms: number): string {
  if (ms < 1) {
    return "under 1 ms";
  }
  return ms < 1000 ? Math.round(ms) + " ms" : (ms / 1000).toFixed(1) + " s";
}

// Example: 95 minutes becomes "1.6 hours".
export function formatDuration(minutes: number): string {
  if (minutes < 1) {
    return "under 1 min";
  }
  if (minutes < 60) {
    return Math.floor(minutes) + " min";
  }
  if (minutes < 24 * 60) {
    return (minutes / 60).toFixed(1) + " hours";
  }
  return (minutes / (24 * 60)).toFixed(1) + " days";
}
