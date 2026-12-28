import * as Sentry from "@sentry/react";

const UNREACHABLE_STATUSES = [502, 503, 504];
const ABORTED_CODES = ["ERR_CANCELED", "ECONNABORTED"];

const stripQuery = (url) => (typeof url === "string" ? url.split("?")[0] : url);

/** 画面の操作や console の内容は送らず、URL の ? 以降を落とす。 */
export const scrubBreadcrumb = (breadcrumb) => {
  const category = breadcrumb.category ?? "";
  if (category === "console" || category.startsWith("ui.")) return null;
  if (!breadcrumb.data) return breadcrumb;
  const data = { ...breadcrumb.data };
  ["url", "from", "to"].forEach((key) => {
    if (data[key]) data[key] = stripQuery(data[key]);
  });
  return { ...breadcrumb, data };
};

/** 通信の例外は送らず(reportRequestFailure とサーバー側が記録する)、URL の ? 以降と Referer を落とす。 */
export const scrubEvent = (event, hint) => {
  if (hint?.originalException?.isAxiosError) return null;
  if (!event.request) return event;
  const userAgent = event.request.headers?.["User-Agent"];
  return {
    ...event,
    request: { url: stripQuery(event.request.url), headers: userAgent ? { "User-Agent": userAgent } : {} },
  };
};

/** REACT_APP_SENTRY_DSN があるときだけ、画面のエラーを Sentry に送る。 */
export const initMonitoring = () => {
  const dsn = process.env.REACT_APP_SENTRY_DSN;
  if (!dsn) return;
  Sentry.init({
    dsn,
    sendDefaultPii: false,
    beforeBreadcrumb: scrubBreadcrumb,
    beforeSend: scrubEvent,
  });
};

/** サーバーに届かなかった通信を記録する。サーバー内の失敗はサーバー側が記録する。 */
export const reportRequestFailure = (error) => {
  const status = error.response?.status;
  if (status !== undefined && !UNREACHABLE_STATUSES.includes(status)) return;
  if (status === undefined && (ABORTED_CODES.includes(error.code) || navigator.onLine === false)) return;

  const method = (error.config?.method ?? "get").toUpperCase();
  const path = stripQuery(error.config?.url) ?? "unknown";
  const result = String(status ?? "network");
  Sentry.captureException(new Error(`API ${method} ${path} に失敗 (${result})`), {
    fingerprint: ["api", method, path, result],
    tags: { api: path, result },
  });
};
