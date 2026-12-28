package com.rmr.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.Map;

import org.junit.jupiter.api.Test;

import io.sentry.Hint;
import io.sentry.SentryEvent;
import io.sentry.protocol.Request;

class MonitoringConfigTest {

    @Test
    void sendsOnlyUrlAndMethodOfTheRequest() {
        Request request = new Request();
        request.setUrl("https://example.invalid/api/books");
        request.setMethod("GET");
        request.setQueryString("query=secret");
        request.setHeaders(Map.of("Referer", "https://example.invalid/?q=secret"));
        request.setCookies("session=secret");
        request.setData("secret");
        SentryEvent event = new SentryEvent();
        event.setRequest(request);

        Request sent = new MonitoringConfig().scrubRequest().execute(event, new Hint()).getRequest();

        assertEquals("https://example.invalid/api/books", sent.getUrl());
        assertEquals("GET", sent.getMethod());
        assertNull(sent.getQueryString());
        assertNull(sent.getHeaders());
        assertNull(sent.getCookies());
        assertNull(sent.getData());
    }
}
