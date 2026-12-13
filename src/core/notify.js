/** Opt-in reminders. They only work while the app is open: there is no server to push from. */

export const notificationsSupported = () => typeof Notification !== 'undefined';

/** Ask for permission. Only call this after the person switched the reminder on. */
export async function requestNotifications() {
  if (!notificationsSupported()) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  try {
    return (await Notification.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}

/**
 * Show the weekly test reminder at most once per day.
 * @returns {boolean} whether a notification was shown
 */
export function notifyWeeklyTest({ enabled, due, lastDay, today, title, body }) {
  if (!enabled || !due || lastDay === today) return false;
  if (!notificationsSupported() || Notification.permission !== 'granted') return false;
  new Notification(title, { body });
  return true;
}

/**
 * Show the daily goal reminder at most once per day.
 * @returns {boolean} whether a notification was shown
 */
export function notifyDailyGoal({ enabled, due, lastDay, today, title, body }) {
  return notifyWeeklyTest({ enabled, due, lastDay, today, title, body });
}
