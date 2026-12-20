import React from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import SentimentGauge from "../components/ui/SentimentGauge";
import {
	DEFAULT_SENTIMENT_THRESHOLDS,
	loadSentimentPreferences,
	normalizeSentimentThresholds,
	saveSentimentPreferences,
	sentimentAlerts,
	sentimentLabel,
} from "../lib/sentiment";

describe("sentiment helpers", () => {
	beforeEach(() => {
		window.localStorage.clear();
	});

	it("uses shared positive/neutral/negative thresholds", () => {
		expect(sentimentLabel(0.39)).toBe("Negative");
		expect(sentimentLabel(0.4)).toBe("Neutral");
		expect(sentimentLabel(0.59)).toBe("Neutral");
		expect(sentimentLabel(0.6)).toBe("Positive");
		expect(sentimentLabel(null)).toBe("Unavailable");
		expect(
			sentimentLabel(0.75, { bearish: 0.7, bullish: 0.8 })
		).toBe("Neutral");
	});

	it("rejects invalid threshold pairs", () => {
		expect(
			normalizeSentimentThresholds({ bearish: 0.8, bullish: 0.2 })
		).toEqual(DEFAULT_SENTIMENT_THRESHOLDS);
		expect(
			normalizeSentimentThresholds({ bearish: -1, bullish: 0.6 })
		).toEqual(DEFAULT_SENTIMENT_THRESHOLDS);
		expect(
			normalizeSentimentThresholds({ bearish: 0.3, bullish: 0.7 })
		).toEqual({ bearish: 0.3, bullish: 0.7 });
	});

	it("persists watchlist, symbol and thresholds", () => {
		saveSentimentPreferences({
			symbols: ["aapl", "MSFT", "AAPL"],
			dashboardSymbol: "msft",
			thresholds: { bearish: 0.3, bullish: 0.7 },
		});
		const loaded = loadSentimentPreferences();
		expect(loaded.symbols).toEqual(["AAPL", "MSFT"]);
		expect(loaded.dashboardSymbol).toBe("MSFT");
		expect(loaded.thresholds).toEqual({ bearish: 0.3, bullish: 0.7 });
	});

	it("returns rows crossing configured thresholds", () => {
		const rows = [
			{ symbol: "AAPL", score: 0.8, error: null },
			{ symbol: "MSFT", score: 0.5, error: null },
			{ symbol: "TSLA", score: 0.2, error: null },
			{ symbol: "NVDA", score: null, error: "No sentiment data returned." },
		];
		expect(
			sentimentAlerts(rows, { bearish: 0.4, bullish: 0.6 }).map(
				(row) => row.symbol
			)
		).toEqual(["AAPL", "TSLA"]);
	});

	it("renders gauge labels from the shared thresholds", () => {
		render(<SentimentGauge score={0.7} />);
		expect(screen.getByText("Positive")).toBeTruthy();
		expect(
			screen.getByRole("img", {
				name: /Sentiment score 0.70 out of 1, Positive/,
			})
		).toBeTruthy();
	});
});
