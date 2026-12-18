import { describe, expect, it } from "vitest";
import {
	getModelMetric,
	mapActivity,
	mapOrder,
	normalizeNewsItem,
	normalizeSentiment,
} from "../lib/mappers";

describe("getModelMetric", () => {
	it.each([
		["missing model", undefined],
		["null model", null],
		["missing performance_metrics", {}],
		["null performance_metrics", { performance_metrics: null }],
		["non-array performance_metrics", { performance_metrics: "accuracy" }],
		["empty performance_metrics", { performance_metrics: [] }],
		["empty array model", []],
		[
			"malformed metric entries",
			{
				performance_metrics: [
					null,
					"accuracy",
					7,
					{},
					{ metric_name: "other", value: 10 },
				],
			},
		],
	])("returns n/a for %s", (_label, model) => {
		expect(getModelMetric(model, "accuracy")).toBe("n/a");
	});

	it("returns n/a when the matched metric has a missing value", () => {
		expect(
			getModelMetric(
				{
					performance_metrics: [
						{ metric_name: "accuracy", value: null },
						{ metric_name: "precision", value: "" },
					],
				},
				"accuracy"
			)
		).toBe("n/a");
		expect(
			getModelMetric(
				{
					performance_metrics: [
						{ metric_name: "precision", value: "" },
					],
				},
				"precision"
			)
		).toBe("n/a");
	});

	it("matches metric names case-insensitively and returns numeric values", () => {
		expect(
			getModelMetric(
				{
					performance_metrics: [
						{ metric_name: "Accuracy", value: "89.4" },
					],
				},
				"accuracy"
			)
		).toBe(89.4);
		expect(
			getModelMetric([{ name: "Precision", metric_value: 87.1 }], "PRECISION")
		).toBe(87.1);
		expect(
			getModelMetric(
				{ performance_metrics: [{ metric: "Recall", value: 0.75 }] },
				"recall"
			)
		).toBe(0.75);
	});
});

describe("normalizeNewsItem", () => {
	it.each([
		["null item", null],
		["undefined item", undefined],
		["null symbols", { symbols: null }],
		["non-array symbols", { symbols: "AAPL" }],
		["empty symbols", { symbols: [] }],
	])("normalizes %s to an empty symbols list", (_label, input) => {
		expect(normalizeNewsItem(input).symbols).toEqual([]);
	});

	it("trims valid symbols and drops blank or non-string entries", () => {
		const item = normalizeNewsItem({
			headline: "  Shares rally  ",
			symbols: ["  AAPL ", "", "   ", null, 42, "MSFT"],
		});

		expect(item.headline).toBe("Shares rally");
		expect(item.symbols).toEqual(["AAPL", "MSFT"]);
	});
});

describe("normalizeSentiment", () => {
	it("returns null for missing or non-numeric values", () => {
		expect(normalizeSentiment(null)).toBeNull();
		expect(normalizeSentiment(undefined)).toBeNull();
		expect(normalizeSentiment("")).toBeNull();
		expect(normalizeSentiment("not-a-number")).toBeNull();
	});

	it("keeps 0..1 values and scales percentage values into 0..1", () => {
		expect(normalizeSentiment(0.68)).toBe(0.68);
		expect(normalizeSentiment("0.25")).toBe(0.25);
		expect(normalizeSentiment(72.4)).toBeCloseTo(0.724, 6);
		expect(normalizeSentiment("82")).toBe(0.82);
	});

	it("clamps out-of-range values into 0..1", () => {
		expect(normalizeSentiment(-2)).toBe(0);
		expect(normalizeSentiment(250)).toBe(1);
	});
});

describe("mapOrder", () => {
	it("maps Alpaca order fields into normalized values", () => {
		const mapped = mapOrder({
			id: "o1",
			symbol: "AAPL",
			side: "BUY",
			type: "LIMIT",
			qty: "20",
			filled_qty: "5",
			filled_avg_price: "187.4",
			limit_price: "188",
			status: "FILLED",
			time_in_force: "day",
			created_at: "2026-12-15T14:32:00Z",
			filled_at: null,
		});

		expect(mapped).toMatchObject({
			id: "o1",
			symbol: "AAPL",
			side: "buy",
			type: "limit",
			qty: 20,
			filledQty: 5,
			filledAvgPrice: 187.4,
			limitPrice: 188,
			status: "filled",
			timeInForce: "day",
			filledAt: null,
		});
		expect(mapped.createdAt).toBeInstanceOf(Date);
		expect(mapped.createdAt.toISOString()).toBe("2026-12-15T14:32:00.000Z");
	});

	it("defaults safely for non-object input", () => {
		expect(mapOrder(null)).toMatchObject({
			id: "",
			symbol: "",
			side: "",
			type: "",
			qty: 0,
			filledQty: 0,
			status: "",
			createdAt: null,
			filledAt: null,
		});
	});
});

describe("mapActivity", () => {
	it("maps FILL activities and filters out other activity types", () => {
		const mapped = mapActivity([
			{
				id: "a1",
				symbol: "AAPL",
				side: "BUY",
				qty: "-20",
				price: "187.4",
				activity_type: "FILL",
				transaction_time: "2026-12-15T14:32:01Z",
			},
			{
				id: "a2",
				symbol: "MSFT",
				side: "buy",
				qty: "5",
				activity_type: "DIV",
			},
			null,
		]);

		expect(mapped).toHaveLength(1);
		expect(mapped[0]).toMatchObject({
			id: "a1",
			symbol: "AAPL",
			side: "buy",
			qty: 20,
			price: 187.4,
			type: "FILL",
		});
		expect(mapped[0].transactionTime).toBeInstanceOf(Date);
	});

	it("returns null for a non-FILL or non-object single activity", () => {
		expect(mapActivity({ id: "a3", activity_type: "DIV" })).toBeNull();
		expect(mapActivity(null)).toBeNull();
	});
});
