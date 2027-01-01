package com.rmr.backend.service;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.rmr.backend.context.AccountRepository;
import com.rmr.backend.model.Account;
import com.rmr.backend.util.BadRequestException;

/**
 * 利用者の「ひとこと」を、運営者の Discord に送ります。
 * 送り先の URL は秘密のため、ログやエラーに含めません。
 */
@Service
public class FeedbackService {
	/** 受け付ける最大文字数 */
	static final int MAX_LENGTH = 500;
	/** 1人が1日に送れる回数 */
	static final int DAILY_LIMIT = 5;
	/** 送信者名。運営側はこの名前で「ひとこと」を見分けます */
	static final String SENDER = "rmr ひとこと";
	/** Discord で URL のプレビューを出さない指定 */
	private static final int SUPPRESS_EMBEDS = 1 << 2;

	private static final Logger log = LoggerFactory.getLogger(FeedbackService.class);

	/** 利用者ごとの、その日に送った回数 */
	private record Sent(LocalDate day, int count) {
	}

	private final Map<Integer, Sent> sent = new ConcurrentHashMap<>();
	private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
	private final ObjectMapper mapper = new ObjectMapper();
	private final AccountRepository accounts;
	private final String webhookUrl;
	private final Clock clock;

	@Autowired
	public FeedbackService(AccountRepository accounts, @Value("${feedback.webhook-url:}") String webhookUrl) {
		this(accounts, webhookUrl, Clock.system(ZoneId.of("Asia/Tokyo")));
	}

	FeedbackService(AccountRepository accounts, String webhookUrl, Clock clock) {
		this.accounts = accounts;
		this.webhookUrl = webhookUrl;
		this.clock = clock;
	}

	/** ひとことを送ります。 */
	public void send(Integer currentUserId, String message) {
		String text = message == null ? "" : message.strip();
		if (text.isEmpty()) {
			throw new BadRequestException("Message is required.");
		}
		if (text.length() > MAX_LENGTH) {
			throw new BadRequestException("Message must be under " + MAX_LENGTH + " characters.");
		}
		if (webhookUrl.isBlank()) {
			throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Feedback is not available.");
		}
		String handle = Account.get(accounts, currentUserId).map(Account::getHandle)
				.orElseThrow(() -> new BadRequestException("User not found."));
		reserve(currentUserId);
		try {
			post(handle, text);
		} catch (RuntimeException e) {
			release(currentUserId);
			throw e;
		}
	}

	private void reserve(Integer userId) {
		LocalDate today = LocalDate.now(clock);
		sent.compute(userId, (id, before) -> {
			int count = before == null || !before.day().equals(today) ? 0 : before.count();
			if (count >= DAILY_LIMIT) {
				throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many messages today.");
			}
			return new Sent(today, count + 1);
		});
	}

	private void release(Integer userId) {
		sent.computeIfPresent(userId, (id, before) -> new Sent(before.day(), Math.max(0, before.count() - 1)));
	}

	/** 本文はコードの枠に入れ、装飾・リンク・メンションが働かないようにします。 */
	private void post(String handle, String text) {
		String body = "📮 ひとこと(@" + handle + ")\n```\n" + text.replace("```", "'''") + "\n```";
		try {
			String json = mapper.writeValueAsString(Map.of(
					"username", SENDER,
					"content", body,
					"flags", SUPPRESS_EMBEDS,
					"allowed_mentions", Map.of("parse", List.of())));
			HttpRequest request = HttpRequest.newBuilder(URI.create(webhookUrl))
					.timeout(Duration.ofSeconds(8))
					.header("Content-Type", "application/json")
					.POST(HttpRequest.BodyPublishers.ofString(json))
					.build();
			int status = client.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
			if (status >= 300) {
				log.warn("ひとことを送れませんでした: HTTP {}", status);
				throw failed();
			}
		} catch (IOException | IllegalArgumentException e) {
			log.warn("ひとことを送れませんでした: {}", e.getClass().getSimpleName());
			throw failed();
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw failed();
		}
	}

	private static ResponseStatusException failed() {
		return new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Could not send feedback.");
	}
}
