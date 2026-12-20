import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("../lib/api", async (importOriginal) => {
	const actual = await importOriginal();
	return {
		...actual,
		getNews: vi.fn(),
	};
});

import * as api from "../lib/api";
import News from "../MainDashboard/pages/News";

describe("News symbol normalization", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	afterEach(() => {
		vi.clearAllMocks();
	});

	it("renders headlines with null symbols without crashing and chips only valid symbols", async () => {
		api.getNews.mockResolvedValue({
			news: [
				{
					id: "n1",
					headline: "Headline without symbols",
					summary: "No ticker metadata.",
					source: "Reuters",
					symbols: null,
					url: "https://example.com/n1",
				},
				{
					id: "n2",
					headline: "Headline with mixed symbols",
					source: "CNBC",
					symbols: [" AAPL ", "", "   ", null, 42, "MSFT"],
					url: "https://example.com/n2",
				},
			],
		});

		const { container } = render(<News />);

		expect(
			await screen.findByText("Headline without symbols")
		).toBeTruthy();
		expect(screen.getByText("Headline with mixed symbols")).toBeTruthy();

		const chips = [
			...container.querySelectorAll("article .rounded-sm"),
		].map((node) => node.textContent);
		expect(chips).toEqual(["AAPL", "MSFT"]);
		expect(screen.queryByText("null")).toBeNull();
		expect(screen.queryByText("42")).toBeNull();
	});

	it("renders a headline image with a lowercase fetchpriority attribute", async () => {
		api.getNews.mockResolvedValue({
			news: [
				{
					id: "n4",
					headline: "Headline with image",
					source: "Reuters",
					symbols: ["AAPL"],
					images: [
						{
							url: "https://example.com/news.png",
							size: "thumb",
						},
					],
				},
			],
		});

		const { container } = render(<News />);

		expect(await screen.findByText("Headline with image")).toBeTruthy();
		expect(container.querySelector("article img")?.getAttribute("fetchpriority")).toBe("high");
	});

	it("renders a headline with non-array symbols without crashing", async () => {
		api.getNews.mockResolvedValue({
			news: [
				{
					id: "n3",
					headline: "Headline with string symbols",
					source: "Reuters",
					symbols: "AAPL",
				},
			],
		});

		const { container } = render(<News />);

		expect(
			await screen.findByText("Headline with string symbols")
		).toBeTruthy();
		expect(container.querySelectorAll("article .rounded-sm")).toHaveLength(0);
	});
});
