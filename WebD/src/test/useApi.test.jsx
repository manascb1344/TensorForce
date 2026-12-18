import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { useApi } from "../hooks/useApi.js";
import { ApiError } from "../lib/api.js";

const Probe = ({ fetcher, deps = [], enabled = true }) => {
	const { data, loading, error, retry } = useApi(fetcher, deps, { enabled });
	const label = loading ? "loading" : error ? "error" : "ready";
	return (
		<div>
			<p data-testid="state">{label}</p>
			<p data-testid="data">{data === null ? "null" : String(data)}</p>
			<p data-testid="error">{error?.message ?? ""}</p>
			<p data-testid="status">{String(error?.status ?? "")}</p>
			<p data-testid="kind">{error?.kind ?? ""}</p>
			<p data-testid="request-id">{error?.requestId ?? ""}</p>
			<button type="button" onClick={retry}>
				retry
			</button>
		</div>
	);
};

describe("useApi error and abort handling", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	afterEach(() => {
		vi.clearAllMocks();
	});

	it("loads data and passes an AbortSignal to the fetcher", async () => {
		const fetcher = vi.fn().mockResolvedValue("payload");
		render(<Probe fetcher={fetcher} />);

		expect(await screen.findByText("payload")).toBeTruthy();
		expect(fetcher).toHaveBeenCalledTimes(1);
		expect(fetcher.mock.calls[0][0]).toBeInstanceOf(AbortSignal);
	});

	it("preserves a structured ApiError including status, kind and metadata", async () => {
		const apiError = new ApiError({
			message: "Upstream failed",
			status: 502,
			data: { error: "Upstream failed" },
			code: "UPSTREAM",
			kind: "http",
			details: { provider: "market" },
			requestId: "req-3",
			retryAfterMs: 2500,
			retryable: true,
		});
		const fetcher = vi.fn().mockRejectedValue(apiError);
		render(<Probe fetcher={fetcher} />);

		expect(await screen.findByText("Upstream failed")).toBeTruthy();
		expect(screen.getByTestId("state").textContent).toBe("error");
		expect(screen.getByTestId("status").textContent).toBe("502");
		expect(screen.getByTestId("kind").textContent).toBe("http");
		expect(screen.getByTestId("request-id").textContent).toBe("req-3");
	});

	it("keeps status and fields from plain structured errors", async () => {
		const fetcher = vi
			.fn()
			.mockRejectedValue({ status: 403, message: "Forbidden", kind: "http" });
		render(<Probe fetcher={fetcher} />);

		expect(await screen.findByText("Forbidden")).toBeTruthy();
		expect(screen.getByTestId("status").textContent).toBe("403");
		expect(screen.getByTestId("kind").textContent).toBe("http");
	});

	it("ignores AbortError quietly", async () => {
		const abort = new Error("Aborted");
		abort.name = "AbortError";
		const fetcher = vi.fn().mockRejectedValue(abort);
		render(<Probe fetcher={fetcher} />);

		await waitFor(() =>
			expect(screen.getByTestId("state").textContent).toBe("ready")
		);
		expect(screen.getByTestId("error").textContent).toBe("");
	});

	it("ignores errors classified as kind abort", async () => {
		const fetcher = vi
			.fn()
			.mockRejectedValue(new ApiError({ message: "Aborted", kind: "abort" }));
		render(<Probe fetcher={fetcher} />);

		await waitFor(() =>
			expect(screen.getByTestId("state").textContent).toBe("ready")
		);
		expect(screen.getByTestId("error").textContent).toBe("");
	});

	it("surfaces timeout errors", async () => {
		const fetcher = vi.fn().mockRejectedValue(
			new ApiError({
				message: "Request timed out. Try again.",
				kind: "timeout",
				code: "TIMEOUT",
				retryable: true,
			})
		);
		render(<Probe fetcher={fetcher} />);

		expect(
			await screen.findByText("Request timed out. Try again.")
		).toBeTruthy();
		expect(screen.getByTestId("kind").textContent).toBe("timeout");
	});

	it("retries after failure and clears the previous error", async () => {
		const fetcher = vi
			.fn()
			.mockRejectedValueOnce(
				new ApiError({ message: "Temporary failure", status: 503 })
			)
			.mockResolvedValueOnce("recovered");
		render(<Probe fetcher={fetcher} />);

		expect(await screen.findByText("Temporary failure")).toBeTruthy();

		fireEvent.click(screen.getByRole("button", { name: "retry" }));

		expect(await screen.findByText("recovered")).toBeTruthy();
		expect(fetcher).toHaveBeenCalledTimes(2);
		expect(screen.getByTestId("error").textContent).toBe("");
	});

	it("aborts the previous request and ignores stale results on dependency change", async () => {
		const signals = [];
		const resolvers = [];
		const fetcher = vi.fn((signal) => {
			signals.push(signal);
			return new Promise((resolve) => {
				resolvers.push(resolve);
			});
		});
		const { rerender } = render(<Probe fetcher={fetcher} deps={["a"]} />);
		await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));

		rerender(<Probe fetcher={fetcher} deps={["b"]} />);
		await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
		expect(signals[0].aborted).toBe(true);

		await act(async () => {
			resolvers[1]("fresh");
		});
		expect(await screen.findByText("fresh")).toBeTruthy();

		await act(async () => {
			resolvers[0]("stale");
		});
		expect(screen.getByTestId("data").textContent).toBe("fresh");
	});

	it("skips fetching and starts not loading when disabled", async () => {
		const fetcher = vi.fn().mockResolvedValue("never");
		render(<Probe fetcher={fetcher} enabled={false} />);

		expect(screen.getByTestId("state").textContent).toBe("ready");
		expect(fetcher).not.toHaveBeenCalled();
	});
});
