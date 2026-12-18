import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("react-toastify", () => ({
	toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("../lib/api", async (importOriginal) => {
	const actual = await importOriginal();
	return {
		...actual,
		fetchModels: vi.fn(),
		getBuyers: vi.fn(),
		addBuyer: vi.fn(),
	};
});

import { toast } from "react-toastify";
import * as api from "../lib/api";
import { ApiError } from "../lib/api";
import Shop from "../MainDashboard/pages/Shop";

const MODEL = {
	model_id: 1,
	model_name: "Momentum LSTM v3",
	description: "Daily direction model.",
	price: 49,
	performance_metrics: [],
};

async function renderLoadedShop() {
	const view = render(<Shop />);
	await screen.findByText("Momentum LSTM v3");
	return view;
}

function getModelButton() {
	return screen.getByRole("button", { name: /get model/i });
}

function clickGetModel() {
	fireEvent.click(getModelButton());
}

describe("Shop model purchases", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		api.fetchModels.mockResolvedValue({
			success: true,
			modeldetails: [MODEL],
		});
		api.getBuyers.mockResolvedValue([]);
		api.addBuyer.mockResolvedValue({
			message: "Buyer added successfully.",
		});
	});

	afterEach(() => {
		vi.clearAllMocks();
	});

	it("loads only models and shows a models-only load error", async () => {
		api.fetchModels.mockRejectedValueOnce(
			new Error("Models unavailable")
		);
		render(<Shop />);

		expect(await screen.findByText("Could not load models")).toBeTruthy();
		expect(api.fetchModels).toHaveBeenCalledTimes(1);
		expect(screen.getByText("Models unavailable")).toBeTruthy();
		expect(screen.queryByText("Momentum LSTM v3")).toBeNull();
		expect(api.getBuyers).not.toHaveBeenCalled();
		expect(api.addBuyer).not.toHaveBeenCalled();
	});

	it("calls addBuyer with the model id only and toasts after it resolves", async () => {
		let resolveAdd;
		api.addBuyer.mockImplementation(
			() =>
				new Promise((resolve) => {
					resolveAdd = resolve;
				})
		);
		await renderLoadedShop();

		clickGetModel();

		await waitFor(() =>
			expect(api.addBuyer).toHaveBeenCalledWith(1)
		);
		expect(api.addBuyer.mock.calls[0]).toHaveLength(1);
		expect(api.addBuyer.mock.calls[0][1]).toBeUndefined();
		expect(api.getBuyers).toHaveBeenCalledWith(1);
		expect(toast.success).not.toHaveBeenCalled();
		expect(getModelButton().disabled).toBe(true);

		resolveAdd({ message: "Buyer added successfully." });

		await waitFor(() =>
			expect(toast.success).toHaveBeenCalledWith(
				'"Momentum LSTM v3" added to your account.'
			)
		);
		expect(getModelButton().disabled).toBe(false);
	});

	it("treats a caller-scoped non-empty buyers body as already owned", async () => {
		api.getBuyers.mockResolvedValue([{ apiKey: "caller-key-only" }]);
		const { container } = await renderLoadedShop();

		clickGetModel();

		await waitFor(() =>
			expect(toast.error).toHaveBeenCalledWith(
				"You already own this model."
			)
		);
		expect(api.addBuyer).not.toHaveBeenCalled();
		expect(toast.success).not.toHaveBeenCalled();
		expect(container.textContent).not.toContain("caller-key-only");
	});

	it.each([[null], [{ buyers: [] }], [undefined]])(
		"treats non-array buyer body %# as not owned",
		async (buyerBody) => {
			api.getBuyers.mockResolvedValue(buyerBody);
			await renderLoadedShop();

			clickGetModel();

			await waitFor(() =>
				expect(api.addBuyer).toHaveBeenCalledWith(1)
			);
			expect(toast.success).toHaveBeenCalled();
		}
	);

	it.each([
		[
			"Buyer already exists.",
			"You already own this model.",
		],
		[
			"Alpaca keys are required.",
			"Set your Alpaca API credentials on the Profile page before getting a model.",
		],
	])("maps 409 %s to the matching toast", async (message, expected) => {
		api.addBuyer.mockRejectedValue(
			new ApiError({ status: 409, message })
		);
		await renderLoadedShop();

		clickGetModel();

		await waitFor(() =>
			expect(toast.error).toHaveBeenCalledWith(expected)
		);
		expect(toast.success).not.toHaveBeenCalled();
		expect(getModelButton().disabled).toBe(false);
	});

	it.each([
		[400, /could not add this model/i],
		[401, /session has expired/i],
		[403, /not allowed/i],
		[404, /not found/i],
		[503, /temporarily unavailable/i],
	])(
		"maps status %s to a clear toast and resets pending",
		async (status, expected) => {
			api.addBuyer.mockRejectedValue(
				new ApiError({ status, message: "backend detail" })
			);
			await renderLoadedShop();

			clickGetModel();

			await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
			expect(toast.error.mock.calls[0][0]).toMatch(expected);
			expect(toast.success).not.toHaveBeenCalled();
			await waitFor(() =>
				expect(getModelButton().disabled).toBe(false)
			);
		}
	);
});
