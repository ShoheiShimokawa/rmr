package com.rmr.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.rmr.backend.context.AccountRepository;
import com.rmr.backend.model.Account;
import com.rmr.backend.util.BadRequestException;
import com.sun.net.httpserver.HttpServer;

class FeedbackServiceTest {

	/** 送り先の代わり。受け取った本文を覚えて、決めた状態コードを返します。 */
	private HttpServer server;
	private final List<String> received = new ArrayList<>();
	private int reply = 204;
	private Instant now = Instant.parse("2030-01-01T00:00:00Z");
	private final AccountRepository accounts = mock(AccountRepository.class);

	/** テストから時刻を進められる時計 */
	private final Clock clock = new Clock() {
		@Override
		public ZoneId getZone() {
			return ZoneOffset.UTC;
		}

		@Override
		public Clock withZone(ZoneId zone) {
			return this;
		}

		@Override
		public Instant instant() {
			return now;
		}
	};

	private FeedbackService service;

	@BeforeEach
	void start() throws IOException {
		server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
		server.createContext("/hook", exchange -> {
			received.add(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
			exchange.sendResponseHeaders(reply, -1);
			exchange.close();
		});
		server.start();
		Account account = new Account();
		account.setHandle("reader");
		when(accounts.findByUserId(1)).thenReturn(Optional.of(account));
		when(accounts.findByUserId(2)).thenReturn(Optional.of(account));
		service = new FeedbackService(accounts, "http://127.0.0.1:" + server.getAddress().getPort() + "/hook", clock);
	}

	@AfterEach
	void stop() {
		server.stop(0);
	}

	@Test
	void 本文はコードの枠に入れて送り_メンションは働かせない() throws Exception {
		service.send(1, "  本棚が使いやすいです ```@everyone  ");

		JsonNode body = new ObjectMapper().readTree(received.get(0));
		assertThat(body.get("username").asText()).isEqualTo("rmr ひとこと");
		assertThat(body.get("content").asText())
				.isEqualTo("📮 ひとこと(@reader)\n```\n本棚が使いやすいです '''@everyone\n```");
		assertThat(body.get("allowed_mentions").get("parse").size()).isZero();
	}

	@Test
	void 空や長すぎる本文は送らない() {
		assertThatThrownBy(() -> service.send(1, "   ")).isInstanceOf(BadRequestException.class);
		assertThatThrownBy(() -> service.send(1, null)).isInstanceOf(BadRequestException.class);
		assertThatThrownBy(() -> service.send(1, "a".repeat(501))).isInstanceOf(BadRequestException.class);
		assertThat(received).isEmpty();
	}

	@Test
	void 送れるのは1人1日5回まで_次の日はまた送れる() {
		for (int i = 0; i < 5; i++) {
			service.send(1, "ひとこと");
		}
		assertStatus(() -> service.send(1, "6回目"), HttpStatus.TOO_MANY_REQUESTS);
		service.send(2, "別の人は送れる");
		now = now.plusSeconds(24 * 60 * 60);
		service.send(1, "次の日");
		assertThat(received).hasSize(7);
	}

	@Test
	void 送れなかった分は数えず_エラーに送り先を含めない() {
		reply = 500;
		for (int i = 0; i < 6; i++) {
			assertStatus(() -> service.send(1, "ひとこと"), HttpStatus.BAD_GATEWAY);
		}
		assertThatThrownBy(() -> service.send(1, "ひとこと")).hasMessageNotContaining("/hook");
		reply = 204;
		service.send(1, "直ったら送れる");
	}

	@Test
	void 送り先がなければ_使えないと返す() {
		FeedbackService unset = new FeedbackService(accounts, "", clock);
		assertStatus(() -> unset.send(1, "ひとこと"), HttpStatus.SERVICE_UNAVAILABLE);
	}

	private static void assertStatus(Runnable send, HttpStatus status) {
		assertThatThrownBy(send::run).isInstanceOfSatisfying(ResponseStatusException.class,
				e -> assertThat(e.getStatusCode()).isEqualTo(status));
	}
}
