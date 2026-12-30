package com.rmr.backend.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.rmr.backend.model.Feedback.SendFeedback;
import com.rmr.backend.service.FeedbackService;

import lombok.AllArgsConstructor;

@RestController
@AllArgsConstructor
@RequestMapping("/api")
public class FeedbackController {
	private final FeedbackService service;

	@PostMapping("/feedback")
	public ResponseEntity<Void> send(@AuthenticationPrincipal Integer currentUserId, @RequestBody SendFeedback params) {
		service.send(currentUserId, params.message());
		return ResponseEntity.ok().build();
	}
}
