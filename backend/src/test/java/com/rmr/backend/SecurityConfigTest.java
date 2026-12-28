package com.rmr.backend;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.SpringBootConfiguration;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration;
import org.springframework.boot.autoconfigure.orm.jpa.HibernateJpaAutoConfiguration;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.rmr.backend.security.JwtAuthFilter;
import com.rmr.backend.security.JwtService;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;

/** 認可の設定が返す状態コードを、実際のサーバーで確かめます(DBは使いません)。 */
@SpringBootTest(classes = SecurityConfigTest.App.class, webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
		"jwt.secret=" + SecurityConfigTest.SECRET,
		"spring.security.oauth2.client.registration.google.client-id=test",
		"spring.security.oauth2.client.registration.google.client-secret=test",
		"frontend.origin=" + SecurityConfigTest.ORIGIN })
class SecurityConfigTest {

	static final String SECRET = "test-only-" + "value-for-security-config-test-0123456789";
	static final String ORIGIN = "http://frontend.example";

	@SpringBootConfiguration
	@EnableAutoConfiguration(exclude = { DataSourceAutoConfiguration.class, HibernateJpaAutoConfiguration.class })
	@Import({ SecurityConfig.class, CorsConfig.class, JwtAuthFilter.class, JwtService.class, Probe.class })
	static class App {
	}

	@RestController
	static class Probe {
		@GetMapping("/api/probe")
		String read() {
			return "ok";
		}

		@PostMapping("/api/probe")
		String write() {
			return "ok";
		}

		@PostMapping("/api/probe/conflict")
		String conflict() {
			throw new ResponseStatusException(HttpStatus.CONFLICT);
		}
	}

	@LocalServerPort
	private int port;

	@Autowired
	private JwtService jwtService;

	private final HttpClient client = HttpClient.newHttpClient();

	private int status(String method, String path, String token) throws Exception {
		HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
				.method(method, HttpRequest.BodyPublishers.noBody());
		if (token != null) {
			request.header("Authorization", "Bearer " + token);
		}
		return client.send(request.build(), HttpResponse.BodyHandlers.discarding()).statusCode();
	}

	private String expiredToken() {
		return Jwts.builder()
				.subject("1")
				.claim("purpose", "session")
				.expiration(Date.from(Instant.now().minusSeconds(60)))
				.signWith(Keys.hmacShaKeyFor(SECRET.getBytes(StandardCharsets.UTF_8)))
				.compact();
	}

	@Test
	void writingWithoutValidTokenReturns401() throws Exception {
		assertThat(status("POST", "/api/probe", null)).isEqualTo(401);
		assertThat(status("POST", "/api/probe", "broken")).isEqualTo(401);
		assertThat(status("POST", "/api/probe", expiredToken())).isEqualTo(401);
	}

	@Test
	void validTokenAndPublicReadAreAllowed() throws Exception {
		assertThat(status("POST", "/api/probe", jwtService.createSessionToken(1))).isEqualTo(200);
		assertThat(status("GET", "/api/probe", null)).isEqualTo(200);
		assertThat(status("GET", "/api/probe", expiredToken())).isEqualTo(200);
	}

	@Test
	void errorsAfterAuthenticationKeepTheirOwnStatus() throws Exception {
		assertThat(status("POST", "/api/probe/conflict", jwtService.createSessionToken(1))).isEqualTo(409);
	}

	@Test
	void screenOnAnotherOriginCanReadThe401() throws Exception {
		HttpRequest request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/probe"))
				.method("POST", HttpRequest.BodyPublishers.noBody())
				.header("Origin", ORIGIN)
				.header("Authorization", "Bearer " + expiredToken())
				.build();

		HttpResponse<Void> response = client.send(request, HttpResponse.BodyHandlers.discarding());

		assertThat(response.statusCode()).isEqualTo(401);
		assertThat(response.headers().firstValue("Access-Control-Allow-Origin")).contains(ORIGIN);
	}

	@Test
	void errorPageItselfIsNotPublic() throws Exception {
		assertThat(status("GET", "/error", null)).isEqualTo(401);
	}
}
