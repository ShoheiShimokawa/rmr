/** ログインが切れたことを知らせるイベント名 */
export const SESSION_EXPIRED = "rmr:session-expired";

/** いまのログインでのリクエストが 401 なら、保存した認証情報を消して知らせます。 */
export function clearExpiredSession(error) {
  if (error.response?.status !== 401) return;
  const token = localStorage.getItem("token");
  const sent = error.config?.headers?.Authorization;
  if (sent !== (token ? `Bearer ${token}` : undefined)) return;
  if (!token && !localStorage.getItem("user")) return;
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  window.dispatchEvent(new Event(SESSION_EXPIRED));
}
