import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("react-toastify", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
	ToastContainer: () => null,
}));

vi.mock("../MainDashboard/CompanyFinancials/components/Search", () => ({
	default: () => null,
}));

vi.mock("../lib/api", () => ({
	submitOrder: vi.fn(),
}));

import { toast } from "react-toastify";
import * as api from "../lib/api";
import StockContext from "../MainDashboard/CompanyFinancials/context/StockContext";
import Header from "../MainDashboard/CompanyFinancials/components/Header";

function renderHeader(stockSymbol = " msft ") {
	return render(
		<StockContext.Provider value={{ stockSymbol }}>
			<Header name="Microsoft Corp" />
		</StockContext.Provider>
	);
}

describe("Financials order header", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		api.submitOrder.mockResolvedValue({
			id: "ord-1",
			status: "accepted",
		});
	});

	afterEach(() => {
		vi.clearAllMocks();
	});

	it("submits a trimmed uppercase symbol and numeric quantity", async () => {
		renderHeader(" msft ");
		fireEvent.change(document.querySelector("#order-quantity"), {
			target: { value: "2" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Buy MSFT" }));

		await waitFor(() =>
			expect(api.submitOrder).toHaveBeenCalledTimes(1)
		);
		const payload = api.submitOrder.mock.calls[0][0];
		expect(payload).toEqual({
			side: "buy",
			type: "market",
			time_in_force: "day",
			symbol: "MSFT",
			qty: 2,
		});
		expect(typeof payload.qty).toBe("number");
		expect(toast.success).toHaveBeenCalledWith(
			"Buy order for MSFT placed."
		);
	});

	it("shows an error toast when order submission fails", async () => {
		api.submitOrder.mockRejectedValueOnce(
			new Error("Alpaca keys are required")
		);
		renderHeader("MSFT");
		fireEvent.change(document.querySelector("#order-quantity"), {
			target: { value: "1" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Buy MSFT" }));

		await waitFor(() =>
			expect(toast.error).toHaveBeenCalledWith(
				"Order failed: Alpaca keys are required"
			)
		);
		expect(toast.success).not.toHaveBeenCalled();
	});
});
