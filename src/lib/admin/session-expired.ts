/**
 * The admin session is a Supabase access token valid for about an hour. When an admin
 * request comes back 401, send the admin to the login page instead of showing an error.
 * Returns true when it redirected.
 */
export function redirectIfSessionExpired(res: Response): boolean {
  if (res.status !== 401) return false;
  // A full page load on purpose: the login page must start without the stale session.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.href = "/admin/login";
  return true;
}
