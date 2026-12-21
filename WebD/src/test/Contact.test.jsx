import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("react-toastify", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
	ToastContainer: () => null,
}));

vi.mock("../components", () => ({
	Navbar: () => null,
	Footer: () => null,
}));

vi.mock("../lib/api", () => ({
	sendContactEmail: vi.fn(),
}));

import { toast } from "react-toastify";
import * as api from "../lib/api";
import Contact from "../Contact";

function submitContactForm() {
	fireEvent.change(document.querySelector("#fullName"), {
		target: { value: "Maya Kulkarni" },
	});
	fireEvent.change(document.querySelector("#email"), {
		target: { value: "maya@example.com" },
	});
	fireEvent.change(document.querySelector("#message"), {
		target: { value: "Hello" },
	});
	fireEvent.submit(document.querySelector("form"));
}

describe("Contact EmailJS submission", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		api.sendContactEmail.mockResolvedValue({ status: 200 });
	});

	afterEach(() => {
		vi.clearAllMocks();
	});

	it("shows success only after EmailJS resolves", async () => {
		render(<Contact />);
		submitContactForm();

		await waitFor(() =>
			expect(api.sendContactEmail).toHaveBeenCalledTimes(1)
		);
		expect(
			await screen.findByText(/Message sent/i)
		).toBeTruthy();
		expect(toast.error).not.toHaveBeenCalled();
	});

	it("surfaces the EmailJS rejection message via toast", async () => {
		api.sendContactEmail.mockRejectedValue(
			new Error("EmailJS service rejected the message")
		);
		render(<Contact />);
		submitContactForm();

		await waitFor(() =>
			expect(toast.error).toHaveBeenCalledWith(
				"EmailJS service rejected the message"
			)
		);
		expect(screen.queryByText(/Message sent/i)).toBeNull();
	});

	it("falls back to a friendly message when the rejection has no message", async () => {
		api.sendContactEmail.mockRejectedValue({});
		render(<Contact />);
		submitContactForm();

		await waitFor(() =>
			expect(toast.error).toHaveBeenCalledWith(
				"The message could not be sent. Check the fields and try again."
			)
		);
		expect(screen.queryByText(/Message sent/i)).toBeNull();
	});
});
