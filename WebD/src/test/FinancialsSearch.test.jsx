import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";

vi.mock("react-toastify", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
	ToastContainer: () => null,
}));

vi.mock("../lib/api", async (importOriginal) => {
	const actual = await importOriginal();
	return { ...actual };
});

vi.mock(
	"../MainDashboard/CompanyFinancials/utils/api/stock-api",
	() => ({
		searchSymbol: vi.fn(),
		fetchStockDetails: vi.fn(),
		fetchQuote: vi.fn(),
	})
);

vi.mock(
	"../MainDashboard/CompanyFinancials/components/Chart",
	() => ({ default: () => null })
);

vi.mock(
	"../MainDashboard/CompanyFinancials/components/Header",
	() => ({ default: () => null })
);

import { ApiError } from "../lib/api";
import * as stockApi from "../MainDashboard/CompanyFinancials/utils/api/stock-api";
import StockContext from "../MainDashboard/CompanyFinancials/context/StockContext";
import Search from "../MainDashboard/CompanyFinancials/components/Search";
import Dashboard from "../MainDashboard/CompanyFinancials/components/Dashboard";

function renderSearch() {
	const setStockSymbol = vi.fn();
	const view = render(
		<StockContext.Provider value={{ stockSymbol: "MSFT", setStockSymbol }}>
			<Search />
		</StockContext.Provider>
	);
	return { ...view, setStockSymbol };
}

function typeSearch(value) {
	fireEvent.change(screen.getByLabelText("Search symbol"), {
		target: { value },
	});
}

describe("CompanyFinancials search and dashboard errors", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		stockApi.searchSymbol.mockResolvedValue({
			result: [{ symbol: "AAPL", description: "Apple Inc" }],
		});
		stockApi.fetchStockDetails.mockResolvedValue({
			name: "Microsoft Corp",
			currency: "USD",
		});
		stockApi.fetchQuote.mockResolvedValue({ c: 420.5, d: 1.2, dp: 0.3 });
	});

	afterEach(() => {
		vi.clearAllMocks();
	});

	it("debounces search and passes an AbortSignal", async () => {
		renderSearch();

		typeSearch("aa");

		await waitFor(
			() =>
				expect(stockApi.searchSymbol).toHaveBeenCalledWith(
					"aa",
					expect.any(AbortSignal)
				),
			{ timeout: 2000 }
		);
		expect(await screen.findByText("Apple Inc")).toBeTruthy();
	});

	it("aborts the previous debounced request when the query changes", async () => {
		const signals = [];
		stockApi.searchSymbol.mockImplementation((query, signal) => {
			signals.push(signal);
			return new Promise((resolve, reject) => {
				signal?.addEventListener("abort", () => {
					const error = new Error("Aborted");
					error.name = "AbortError";
					reject(error);
				});
				if (query === "aap") resolve({ result: [] });
			});
		});
		renderSearch();

		typeSearch("aa");
		await waitFor(
			() => expect(stockApi.searchSymbol).toHaveBeenCalledTimes(1),
			{ timeout: 2000 }
		);
		expect(signals[0].aborted).toBe(false);

		typeSearch("aap");
		await waitFor(() => expect(signals[0].aborted).toBe(true));
		await waitFor(
			() => expect(stockApi.searchSymbol).toHaveBeenCalledTimes(2),
			{ timeout: 2000 }
		);
		expect(stockApi.searchSymbol.mock.calls[1][0]).toBe("aap");
		expect(signals[1]).toBeInstanceOf(AbortSignal);
	});

	it("shows a visible search error for non-2xx failures", async () => {
		stockApi.searchSymbol.mockRejectedValue(
			new ApiError({ status: 502, message: "Search unavailable" })
		);
		renderSearch();

		typeSearch("aa");

		expect(await screen.findByText("Search unavailable")).toBeTruthy();
		expect(screen.getByRole("alert").textContent).toContain(
			"Search unavailable"
		);
	});

	it("ignores AbortError without showing a search error", async () => {
		const abort = new Error("Aborted");
		abort.name = "AbortError";
		stockApi.searchSymbol.mockRejectedValue(abort);
		renderSearch();

		typeSearch("aa");

		await waitFor(
			() => expect(stockApi.searchSymbol).toHaveBeenCalledTimes(1),
			{ timeout: 2000 }
		);
		expect(screen.queryByRole("alert")).toBeNull();
	});

	it("shows an error when the search payload is malformed", async () => {
		stockApi.searchSymbol.mockResolvedValue(null);
		renderSearch();

		typeSearch("aa");

		expect(
			await screen.findByText("The search response was malformed.")
		).toBeTruthy();
	});

	it("retries both quote and profile from a single Try again action", async () => {
		stockApi.fetchStockDetails
			.mockRejectedValueOnce(
				new ApiError({ status: 502, message: "Profile upstream failed" })
			)
			.mockResolvedValueOnce({ name: "Microsoft Corp", currency: "USD" });
		stockApi.fetchQuote
			.mockRejectedValueOnce(
				new ApiError({ status: 502, message: "Quote upstream failed" })
			)
			.mockResolvedValueOnce({ c: 420.5, d: 1.2, dp: 0.3 });

		render(
			<StockContext.Provider value={{ stockSymbol: "MSFT" }}>
				<Dashboard />
			</StockContext.Provider>
		);

		expect(
			await screen.findByText("Company profile unavailable")
		).toBeTruthy();
		expect(screen.getByText("Quote unavailable")).toBeTruthy();

		fireEvent.click(screen.getAllByRole("button", { name: "Try again" })[0]);

		expect(await screen.findByText(/Microsoft Corp/)).toBeTruthy();
		await waitFor(() => {
			expect(stockApi.fetchStockDetails).toHaveBeenCalledTimes(2);
			expect(stockApi.fetchQuote).toHaveBeenCalledTimes(2);
		});
	});
});
