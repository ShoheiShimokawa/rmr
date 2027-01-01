package com.rmr.backend.model;

/** 利用者から運営者への「ひとこと」。DBには保存しません。 */
public class Feedback {

	/** ひとことの送信内容。 */
	public record SendFeedback(String message) {
	}
}
