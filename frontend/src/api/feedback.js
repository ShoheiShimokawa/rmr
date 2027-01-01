import http from "./http";

/** 運営者への「ひとこと」を送る。 */
export const sendFeedback = (message) => {
  return http.post("feedback", { message });
};
