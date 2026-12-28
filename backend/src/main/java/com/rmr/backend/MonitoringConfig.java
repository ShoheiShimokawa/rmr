package com.rmr.backend;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import io.sentry.SentryOptions;
import io.sentry.protocol.Request;

/** エラーを Sentry に送るときの設定。 */
@Configuration
public class MonitoringConfig {

    /** 要求の情報は、URL(? より前)とメソッドだけにする。 */
    @Bean
    SentryOptions.BeforeSendCallback scrubRequest() {
        return (event, hint) -> {
            Request request = event.getRequest();
            if (request != null) {
                request.setQueryString(null);
                request.setHeaders(null);
                request.setCookies(null);
                request.setData(null);
            }
            return event;
        };
    }
}
