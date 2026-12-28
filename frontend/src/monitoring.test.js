import * as Sentry from "@sentry/react";
import { initMonitoring, reportRequestFailure, scrubBreadcrumb, scrubEvent } from "./monitoring";

jest.mock("@sentry/react", () => ({ init: jest.fn(), captureException: jest.fn() }));

const failure = ({ status, code, method = "post", url = "post/good" } = {}) => ({
  code,
  config: { method, url },
  response: status === undefined ? undefined : { status },
});

describe("initMonitoring", () => {
  const original = process.env.REACT_APP_SENTRY_DSN;
  afterEach(() => {
    process.env.REACT_APP_SENTRY_DSN = original;
  });

  test("送り先がなければ何もしない", () => {
    delete process.env.REACT_APP_SENTRY_DSN;
    initMonitoring();
    expect(Sentry.init).not.toHaveBeenCalled();
  });

  test("送り先があれば、個人の情報を送らない設定で始める", () => {
    process.env.REACT_APP_SENTRY_DSN = "https://public@example.invalid/1";
    initMonitoring();
    expect(Sentry.init).toHaveBeenCalledWith(expect.objectContaining({ sendDefaultPii: false }));
  });
});

describe("reportRequestFailure", () => {
  test.each([undefined, 502, 503, 504])("サーバーに届かない失敗は記録する: %s", (status) => {
    reportRequestFailure(failure({ status, code: "ERR_NETWORK" }));
    const result = String(status ?? "network");
    expect(Sentry.captureException).toHaveBeenCalledWith(expect.any(Error), {
      fingerprint: ["api", "POST", "post/good", result],
      tags: { api: "post/good", result },
    });
  });

  test.each([400, 401, 403, 404, 500])("サーバーが返した失敗は記録しない: %s", (status) => {
    reportRequestFailure(failure({ status }));
    expect(Sentry.captureException).not.toHaveBeenCalled();
  });

  test.each(["ERR_CANCELED", "ECONNABORTED"])("中断した通信は記録しない: %s", (code) => {
    reportRequestFailure(failure({ code }));
    expect(Sentry.captureException).not.toHaveBeenCalled();
  });

  test("オフラインのときは記録しない", () => {
    const onLine = jest.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    reportRequestFailure(failure({ code: "ERR_NETWORK" }));
    onLine.mockRestore();
    expect(Sentry.captureException).not.toHaveBeenCalled();
  });

  test("URL の ? 以降は送らない", () => {
    reportRequestFailure(failure({ method: "get", url: "books?query=secret", code: "ERR_NETWORK" }));
    expect(Sentry.captureException).toHaveBeenCalledWith(
      expect.objectContaining({ message: "API GET books に失敗 (network)" }),
      expect.objectContaining({ tags: { api: "books", result: "network" } })
    );
  });
});

describe("送る内容の間引き", () => {
  test("console と画面の操作の記録は送らない", () => {
    expect(scrubBreadcrumb({ category: "console", message: "x" })).toBeNull();
    expect(scrubBreadcrumb({ category: "ui.click", message: "button" })).toBeNull();
  });

  test("記録の URL は ? 以降を落とす", () => {
    expect(scrubBreadcrumb({ category: "xhr", data: { url: "books?query=secret", status_code: 500 } }).data).toEqual({
      url: "books",
      status_code: 500,
    });
    expect(scrubBreadcrumb({ category: "navigation", data: { from: "/a?x=1", to: "/b?y=2" } }).data).toEqual({
      from: "/a",
      to: "/b",
    });
  });

  test("通信の例外は送らない", () => {
    expect(scrubEvent({}, { originalException: { isAxiosError: true } })).toBeNull();
  });

  test("要求の情報は、URL と User-Agent だけにする", () => {
    const event = { request: { url: "https://example.invalid/a?b=1", headers: { "User-Agent": "UA", Referer: "https://example.invalid/?q=1" } } };
    expect(scrubEvent(event, {}).request).toEqual({ url: "https://example.invalid/a", headers: { "User-Agent": "UA" } });
  });
});
