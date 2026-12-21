import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const authState = vi.hoisted(() => ({
	user: { name: "Maya Kulkarni", email: "a@example.com" },
}));

vi.mock("../auth/AuthProvider", () => ({
	useAuth0: () => ({ user: authState.user }),
}));

vi.mock("react-toastify", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
	ToastContainer: () => null,
}));

vi.mock("../lib/api", async (importOriginal) => {
	const actual = await importOriginal();
	return {
		...actual,
		getKeys: vi.fn(),
		updateKeys: vi.fn(),
	};
});

import { toast } from "react-toastify";
import * as api from "../lib/api";
import { ApiError } from "../lib/api";
import Profile from "../MainDashboard/pages/Profile";

const STORED_RESPONSE = {
	success: true,
	hasApiKey: true,
	hasApiSecretKey: true,
	apiKey: "raw-api-key-value",
	apiSecretKey: "raw-api-secret-value",
};

function openForm() {
	fireEvent.click(
		screen.getByRole("button", { name: "Update credentials" })
	);
}

function fillForm(apiKey, apiSecretKey) {
	const keyInput = document.querySelector("#profile-api-key");
	const secretInput = document.querySelector("#profile-api-secret");
	fireEvent.change(keyInput, { target: { value: apiKey } });
	fireEvent.change(secretInput, { target: { value: apiSecretKey } });
}

function saveButton() {
	return screen.getByRole("button", { name: /save credentials/i });
}

describe("Profile credentials", () => {
	beforeEach(() => {
		authState.user = { name: "Maya Kulkarni", email: "a@example.com" };
		vi.clearAllMocks();
		api.getKeys.mockResolvedValue(STORED_RESPONSE);
		api.updateKeys.mockResolvedValue({ message: "updated" });
	});

	afterEach(() => {
		vi.clearAllMocks();
	});

	it("renders fixed configured masks and never exposes raw keys or a show toggle", async () => {
		const { container } = render(<Profile />);

		expect(await screen.findAllByText("Configured")).toHaveLength(2);
		expect(screen.queryByText("Not set")).toBeNull();
		expect(container.textContent).not.toContain("raw-api-key-value");
		expect(container.textContent).not.toContain("raw-api-secret-value");
		expect(container.textContent).toContain("••••••••");
		expect(
			screen.queryByRole("button", { name: /show|hide/i })
		).toBeNull();
		expect(api.getKeys).toHaveBeenCalledWith(
			"a@example.com",
			expect.anything()
		);
	});

	it("renders Not set for missing credentials", async () => {
		api.getKeys.mockResolvedValue({
			success: true,
			hasApiKey: false,
			hasApiSecretKey: false,
		});
		render(<Profile />);

		expect(await screen.findAllByText("Not set")).toHaveLength(2);
		expect(screen.queryByText("Configured")).toBeNull();
	});

	it("renders partial boolean flags independently", async () => {
		api.getKeys.mockResolvedValue({
			success: true,
			hasApiKey: true,
			hasApiSecretKey: false,
		});
		render(<Profile />);

		expect(await screen.findByText("Configured")).toBeTruthy();
		expect(await screen.findByText("Not set")).toBeTruthy();
	});

	it("ignores raw key fields in the payload", async () => {
		api.getKeys.mockResolvedValue({
			success: true,
			apiKey: "raw-api-key-value",
			apiSecretKey: "raw-api-secret-value",
		});
		const { container } = render(<Profile />);

		expect(await screen.findAllByText("Not set")).toHaveLength(2);
		expect(screen.queryByText("Configured")).toBeNull();
		expect(container.textContent).not.toContain("raw-api-key-value");
		expect(container.textContent).not.toContain("raw-api-secret-value");
	});

	it("renders initials instead of a user picture avatar", async () => {
		authState.user = {
			name: "Maya Kulkarni",
			email: "a@example.com",
			picture: "https://example.com/avatar.png",
		};
		const { container } = render(<Profile />);
		await screen.findAllByText("Configured");

		expect(container.querySelector("img")).toBeNull();
		expect(screen.getByText("MK")).toBeTruthy();
	});

	it("shows a visible sign-in error and skips fetching when email is missing", () => {
		authState.user = { name: "No Email" };
		render(<Profile />);

		expect(screen.getByText("Sign in required")).toBeTruthy();
		expect(
			screen.getByText(
				"Sign in to view and update your Alpaca credentials."
			)
		).toBeTruthy();
		expect(api.getKeys).not.toHaveBeenCalled();
		expect(
			screen.getByRole("button", { name: "Update credentials" })
				.disabled
		).toBe(true);
	});

	it("starts the form empty with required password secret input", async () => {
		const { container } = render(<Profile />);
		await screen.findAllByText("Configured");

		openForm();

		const keyInput = container.querySelector("#profile-api-key");
		const secretInput = container.querySelector("#profile-api-secret");
		expect(keyInput.value).toBe("");
		expect(secretInput.value).toBe("");
		expect(keyInput.required).toBe(true);
		expect(secretInput.required).toBe(true);
		expect(keyInput.getAttribute("autocomplete")).toBe("off");
		expect(secretInput.getAttribute("autocomplete")).toBe("off");
		expect(secretInput.type).toBe("password");
	});

	it("validates trimmed non-empty values and maximum length before requesting", async () => {
		render(<Profile />);
		await screen.findAllByText("Configured");
		openForm();

		fillForm("   ", "secret-value");
		fireEvent.click(saveButton());
		expect(screen.getByRole("alert").textContent).toMatch(
			/enter both an alpaca api key and api secret/i
		);
		expect(api.updateKeys).not.toHaveBeenCalled();

		fillForm("key-value", "   ");
		fireEvent.click(saveButton());
		expect(screen.getByRole("alert").textContent).toMatch(
			/enter both an alpaca api key and api secret/i
		);
		expect(api.updateKeys).not.toHaveBeenCalled();

		fillForm("k".repeat(513), "secret-value");
		fireEvent.click(saveButton());
		expect(screen.getByRole("alert").textContent).toMatch(/512/);
		expect(api.updateKeys).not.toHaveBeenCalled();
	});

	it("trims values, sends no email, and toasts only after updateKeys resolves", async () => {
		let resolveSave;
		api.updateKeys.mockImplementation(
			() =>
				new Promise((resolve) => {
					resolveSave = resolve;
				})
		);
		render(<Profile />);
		await screen.findAllByText("Configured");
		openForm();

		fillForm("  key-new  ", "  secret-new  ");
		fireEvent.click(saveButton());

		await waitFor(() =>
			expect(api.updateKeys).toHaveBeenCalledTimes(1)
		);
		expect(api.updateKeys).toHaveBeenCalledWith({
			apiKey: "key-new",
			apiSecretKey: "secret-new",
		});
		const payload = api.updateKeys.mock.calls[0][0];
		expect(payload).not.toHaveProperty("email");
		expect(toast.success).not.toHaveBeenCalled();
		expect(saveButton().disabled).toBe(true);

		api.getKeys.mockResolvedValue({
			success: true,
			hasApiKey: true,
			hasApiSecretKey: true,
		});
		resolveSave({ message: "updated" });

		await waitFor(() =>
			expect(toast.success).toHaveBeenCalledWith(
				"Credentials updated."
			)
		);
		expect(api.getKeys).toHaveBeenCalledTimes(2);
	});

	it.each([
		[
			new ApiError({ status: 401, message: "Unauthorized" }),
			/session has expired/i,
		],
		[
			new ApiError({ status: 403, message: "Forbidden" }),
			/not allowed/i,
		],
		[
			new ApiError({ status: 404, message: "User not found" }),
			/profile could not be found/i,
		],
		[
			new ApiError({
				status: 503,
				message: "Key encryption is not configured",
			}),
			/temporarily unavailable/i,
		],
		[
			new ApiError({
				message: "Network down",
				kind: "network",
				retryable: true,
			}),
			/network down/i,
		],
		[new Error("Network down"), /network down/i],
	])(
		"shows an inline error for status/error %#",
		async (failure, expected) => {
			api.updateKeys.mockRejectedValue(failure);
			render(<Profile />);
			await screen.findAllByText("Configured");
			openForm();

			fillForm("key-new", "secret-new");
			fireEvent.click(saveButton());

			const alert = await screen.findByRole("alert");
			expect(alert.textContent).toMatch(expected);
			expect(toast.success).not.toHaveBeenCalled();
			await waitFor(() =>
				expect(saveButton().disabled).toBe(false)
			);
		}
	);
});
