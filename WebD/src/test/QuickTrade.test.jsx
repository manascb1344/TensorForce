import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("react-toastify", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
	ToastContainer: () => null,
}));

vi.mock("../lib/api", async (importOriginal) => {
	const actual = await importOriginal();
	return {
		...actual,
		getLatestBar: vi.fn(),
		submitOrder: vi.fn(),
	};
});

import { toast } from "react-toastify";
import * as api from "../lib/api";
import { ApiError } from "../lib/api";
import QuickTrade from "../MainDashboard/components/QuickTrade";

function setInput(selector, value) {
	fireEvent.change(document.querySelector(selector), {
		target: { value },
	});
}

describe("QuickTrade Alpaca proxy wiring", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		api.getLatestBar.mockResolvedValue({ bars: {} });
		api.submitOrder.mockResolvedValue({
			id: "ord-1",
			status: "accepted",
		});
	});

	afterEach(() => {
		vi.clearAllMocks();
	});

	it("renders the latest bar price from the backend bars response shape", async () => {
		api.getLatestBar.mockResolvedValue({
			bars: { AAPL: { c: 195.64 } },
		});
		render(<QuickTrade />);

		setInput("#qt-symbol", " aapl ");

		await waitFor(() =>
			expect(api.getLatestBar).toHaveBeenCalledWith(
				"AAPL",
				expect.anything()
			)
		);
		await waitFor(() =>
			expect(screen.getAllByText(/195\.64/).length).toBeGreaterThan(0)
		);
		expect(
			screen.getByText(/Latest trade price/i).textContent
		).toContain("195.64");
	});

	it("submits numeric qty and keeps limit prices numeric", async () => {
		render(<QuickTrade />);

		setInput("#qt-symbol", "msft");
		setInput("#qt-order-type", "limit");
		setInput("#qt-limit-price", "420.5");
		setInput("#qt-quantity", "3");
		fireEvent.click(
			screen.getByRole("button", { name: "Place buy order" })
		);

		await waitFor(() =>
			expect(api.submitOrder).toHaveBeenCalledTimes(1)
		);
		const payload = api.submitOrder.mock.calls[0][0];
		expect(payload).toEqual({
			side: "buy",
			type: "limit",
			time_in_force: "day",
			symbol: "MSFT",
			qty: 3,
			limit_price: 420.5,
		});
		expect(typeof payload.qty).toBe("number");
		expect(typeof payload.limit_price).toBe("number");
		expect(toast.success).toHaveBeenCalledWith(
			"Buy order for 3 MSFT submitted."
		);
	});

	it("retains numeric validation before submitting", async () => {
		render(<QuickTrade />);

		setInput("#qt-symbol", "AAPL");
		setInput("#qt-quantity", "");
		fireEvent.click(
			screen.getByRole("button", { name: "Place buy order" })
		);

		expect(
			await screen.findByText(/whole number of at least 1/i)
		).toBeTruthy();
		expect(api.submitOrder).not.toHaveBeenCalled();
	});

	it("shows an error toast when the order request fails", async () => {
		api.submitOrder.mockRejectedValueOnce(
			new Error("Alpaca keys are required")
		);
		render(<QuickTrade />);

		setInput("#qt-symbol", "AAPL");
		setInput("#qt-quantity", "2");
		fireEvent.click(
			screen.getByRole("button", { name: "Place buy order" })
		);

		await waitFor(() =>
			expect(toast.error).toHaveBeenCalledWith(
				"Order failed: Alpaca keys are required"
			)
		);
		expect(toast.success).not.toHaveBeenCalled();
	});

	it("shows bar fetch failures visibly instead of a silent n/a", async () => {
		api.getLatestBar.mockRejectedValueOnce(
			new ApiError({ status: 502, message: "Bars upstream failed" })
		);
		render(<QuickTrade />);

		setInput("#qt-symbol", "tsla");

		const alert = await screen.findByRole("alert");
		expect(alert.textContent).toContain("Could not load price");
		expect(alert.textContent).toContain("Bars upstream failed");
	});

	it.each([
		[
			new ApiError({ status: 400, message: "Invalid order" }),
			/check the symbol, quantity, and order type/i,
		],
		[
			new ApiError({ status: 401, message: "Unauthorized" }),
			/session has expired/i,
		],
		[
			new ApiError({ status: 403, message: "Forbidden" }),
			/not allowed to place this order/i,
		],
		[
			new ApiError({ status: 409, message: "Alpaca keys are required" }),
			/set your Alpaca API credentials/i,
		],
		[
			new ApiError({ status: 503, message: "Service unavailable" }),
			/temporarily unavailable/i,
		],
		[
			new ApiError({ message: "Timed out", kind: "timeout" }),
			/timed out/i,
		],
	])(
		"maps order failures to clear toasts (%#)",
		async (failure, expected) => {
			api.submitOrder.mockRejectedValueOnce(failure);
			render(<QuickTrade />);

			setInput("#qt-symbol", "AAPL");
			fireEvent.click(
				screen.getByRole("button", { name: "Place buy order" })
			);

			await waitFor(() =>
				expect(toast.error).toHaveBeenCalledTimes(1)
			);
			expect(toast.error.mock.calls[0][0]).toMatch(expected);
			expect(toast.success).not.toHaveBeenCalled();
		}
	);
});
