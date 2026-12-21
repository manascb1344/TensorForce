import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("react-toastify", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
	ToastContainer: () => null,
}));

vi.mock("../auth/AuthProvider", () => ({
	useAuth0: () => ({ user: { name: "Maya Kulkarni", email: "maya@example.com" } }),
}));

vi.mock("@emailjs/browser", () => ({
	default: {
		sendForm: vi.fn().mockResolvedValue({ status: 200 }),
	},
}));

vi.mock("../lib/api", async (importOriginal) => {
	const actual = await importOriginal();
	return {
		...actual,
		getAccount: vi.fn(),
		getClock: vi.fn(),
		getDashboard: vi.fn(),
		getSentiment: vi.fn(),
		getLatestBar: vi.fn(),
		submitOrder: vi.fn(),
		getActivities: vi.fn(),
		getPortfolioHistory: vi.fn(),
		getNews: vi.fn(),
		getOrders: vi.fn(),
		getPositions: vi.fn(),
		fmpSearch: vi.fn(),
		addModel: vi.fn(),
	};
});

import { toast } from "react-toastify";
import * as api from "../lib/api";
import { ApiError } from "../lib/api";
import Dashboard from "../MainDashboard/pages/Dashboard";
import SentimentPage from "../MainDashboard/pages/SentimentPage";
import News from "../MainDashboard/pages/News";
import Orders from "../MainDashboard/pages/Orders";
import Positions from "../MainDashboard/pages/Positions";
import Heatmap from "../MainDashboard/pages/Heatmap";
import Contribute from "../MainDashboard/pages/Contribute";

function renderWithRouter(ui) {
	return render(<MemoryRouter>{ui}</MemoryRouter>);
}

function fillContributeForm() {
	const values = {
		"#contribute-first-name": "Maya",
		"#contribute-last-name": "Kulkarni",
		"#contribute-email": "maya@example.com",
		"#contribute-repo": "https://github.com/maya/model",
		"#contribute-model-name": "Momentum LSTM",
		"#contribute-price": "49",
	};
	Object.entries(values).forEach(([selector, value]) => {
		fireEvent.change(document.querySelector(selector), {
			target: { value },
		});
	});
}

describe("page error matrix", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		api.getDashboard.mockResolvedValue({
			success: true,
			account: {
				account_number: "PA123",
				equity: "1000",
				last_equity: "950",
				buying_power: "500",
				cash: "250",
			},
			clock: { is_open: true },
			portfolioHistory: {
				timestamp: [],
				equity: [],
				profit_loss: [],
			},
			activities: [],
			sentiment: 0.68,
			errors: {},
		});
		api.getAccount.mockResolvedValue({
			account_number: "PA123",
			equity: "1000",
			last_equity: "950",
			buying_power: "500",
			cash: "250",
		});
		api.getClock.mockResolvedValue({ is_open: true });
		api.getSentiment.mockResolvedValue(0.68);
		api.getLatestBar.mockResolvedValue({ bars: {} });
		api.submitOrder.mockResolvedValue({ id: "ord-1" });
		api.getActivities.mockResolvedValue([]);
		api.getPortfolioHistory.mockResolvedValue({
			timestamp: [],
			equity: [],
			profit_loss: [],
		});
		api.getNews.mockResolvedValue({ news: [] });
		api.getOrders.mockResolvedValue([]);
		api.getPositions.mockResolvedValue([]);
		api.fmpSearch.mockResolvedValue([{ symbol: "NVDA" }]);
		api.addModel.mockResolvedValue({ message: "Model added successfully." });
	});

	afterEach(() => {
		vi.clearAllMocks();
	});

	it("Dashboard shows clock and sentiment errors instead of guessed states", async () => {
		api.getDashboard.mockResolvedValue({
			success: true,
			account: {
				account_number: "PA123",
				equity: "1000",
				last_equity: "950",
				buying_power: "500",
				cash: "250",
			},
			clock: null,
			portfolioHistory: {
				timestamp: [],
				equity: [],
				profit_loss: [],
			},
			activities: [],
			sentiment: null,
			errors: {
				clock: "Clock service failed",
				sentiment: "Sentiment service failed",
			},
		});
		renderWithRouter(<Dashboard />);

		expect(await screen.findByText(/Market status unavailable/i)).toBeTruthy();
		expect(screen.getByText(/Clock service failed/i)).toBeTruthy();
		expect(screen.queryByText(/^Closed$/i)).toBeNull();
		expect(await screen.findByText("Sentiment service failed")).toBeTruthy();
	});

	it("News shows an error state for malformed payloads instead of empty", async () => {
		api.getNews.mockResolvedValue({ success: true });
		render(<News />);

		expect(
			await screen.findByText("The news response was malformed.")
		).toBeTruthy();
		expect(screen.queryByText("No news yet")).toBeNull();
	});

	it("News shows an error state for non-2xx responses", async () => {
		api.getNews.mockRejectedValue(
			new ApiError({ status: 401, message: "Upstream news request failed" })
		);
		render(<News />);

		expect(await screen.findByText("Could not load news")).toBeTruthy();
		expect(
			screen.getByText("Upstream news request failed")
		).toBeTruthy();
		expect(screen.queryByText("No news yet")).toBeNull();
	});

	it("Orders shows an error state for malformed payloads instead of empty", async () => {
		api.getOrders.mockResolvedValue({ orders: [] });
		render(<Orders />);

		expect(
			await screen.findByText("The orders response was malformed.")
		).toBeTruthy();
		expect(screen.queryByText("No orders placed yet.")).toBeNull();
	});

	it("Positions shows an error state for malformed payloads", async () => {
		api.getPositions.mockResolvedValue({});
		render(<Positions />);

		expect(
			await screen.findByText("The positions response was malformed.")
		).toBeTruthy();
		expect(screen.queryByText("No open positions.")).toBeNull();
	});

	it("Positions shows an error state when the account payload is malformed", async () => {
		api.getAccount.mockResolvedValue(null);
		render(<Positions />);

		expect(
			await screen.findByText("The account response was malformed.")
		).toBeTruthy();
	});

	it("Heatmap shows an error state for malformed history instead of empty", async () => {
		api.getPortfolioHistory.mockResolvedValue({
			timestamp: [],
			equity: [],
		});
		render(<Heatmap />);

		expect(
			await screen.findByText(
				"The portfolio history response was malformed."
			)
		).toBeTruthy();
		expect(screen.queryByText("No history yet")).toBeNull();
	});

	it.each([
		[400, /check the model name and price/i],
		[401, /session has expired/i],
		[403, /not allowed to submit models/i],
		[413, /submission is too large/i],
		[503, /temporarily unavailable/i],
	])(
		"Contribute surfaces status %s without a success toast",
		async (status, expected) => {
			api.addModel.mockRejectedValue(
				new ApiError({ status, message: "backend detail" })
			);
			render(<Contribute />);
			fillContributeForm();

			fireEvent.click(screen.getByRole("button", { name: "Submit model" }));

			const alert = await screen.findByRole("alert");
			expect(alert.textContent).toMatch(expected);
			expect(toast.error).toHaveBeenCalledWith(
				expect.stringMatching(expected)
			);
			expect(toast.success).not.toHaveBeenCalled();
			expect(screen.queryByText("Submission received")).toBeNull();
		}
	);

	it("Contribute does not toast success for a malformed response", async () => {
		api.addModel.mockResolvedValue("unexpected-string");
		render(<Contribute />);
		fillContributeForm();

		fireEvent.click(screen.getByRole("button", { name: "Submit model" }));

		expect(
			await screen.findByText(
				"Unexpected response from the server. Please try again."
			)
		).toBeTruthy();
		expect(toast.error).toHaveBeenCalledWith(
			"Unexpected response from the server. Please try again."
		);
		expect(toast.success).not.toHaveBeenCalled();
		expect(screen.queryByText("Submission received")).toBeNull();
	});

	it("SentimentPage shows per-symbol failures in rows and banner, then retries", async () => {
		api.getSentiment.mockImplementation((symbol) => {
			if (symbol === "AAPL") {
				return Promise.reject(
					new ApiError({ status: 502, message: "Sentiment upstream failed" })
				);
			}
			return Promise.resolve(0.8);
		});
		render(<SentimentPage />);

		expect(
			await screen.findByText("Some symbols could not be loaded")
		).toBeTruthy();
		expect(
			screen.getAllByText(/Sentiment upstream failed/i).length
		).toBeGreaterThan(0);
		expect(screen.getAllByText("Unavailable").length).toBeGreaterThan(0);

		api.getSentiment.mockResolvedValue(0.8);
		fireEvent.click(screen.getByRole("button", { name: "Retry" }));

		await waitFor(() =>
			expect(
				screen.queryByText("Some symbols could not be loaded")
			).toBeNull()
		);
		expect(screen.getByText("AAPL")).toBeTruthy();
	});

	it("SentimentPage shows a visible symbol search error", async () => {
		api.fmpSearch.mockRejectedValue(
			new ApiError({ status: 502, message: "Search unavailable" })
		);
		render(<SentimentPage />);
		await screen.findByText("AAPL");

		fireEvent.change(document.querySelector("#sentiment-search"), {
			target: { value: "ZZZ" },
		});
		fireEvent.click(screen.getByRole("button", { name: "Add symbol" }));

		expect(await screen.findByText("Search unavailable")).toBeTruthy();
		expect(toast.error).toHaveBeenCalledWith("Search unavailable");
	});
});
