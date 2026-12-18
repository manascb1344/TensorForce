import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const hoisted = vi.hoisted(() => ({
	auth: {
		isAuthenticated: true,
		user: {
			sub: "auth0|a",
			email: "a@example.com",
			name: "Maya Kulkarni",
		},
		loginWithRedirect: null,
		logout: null,
	},
	events: [],
}));

vi.mock("@auth0/auth0-react", () => ({
	useAuth0: () => ({
		isAuthenticated: hoisted.auth.isAuthenticated,
		user: hoisted.auth.user ? { ...hoisted.auth.user } : undefined,
		loginWithRedirect: hoisted.auth.loginWithRedirect,
		logout: hoisted.auth.logout,
	}),
}));

vi.mock("../lib/api", async (importOriginal) => {
	const actual = await importOriginal();
	return { ...actual, authenticate: vi.fn() };
});

vi.mock("../MainDashboard/components/Sidebar", () => ({
	default: () => null,
}));
vi.mock("../MainDashboard/components/Navbar", () => ({
	default: () => null,
}));
vi.mock("../MainDashboard/components/ThemeSettings", () => ({
	default: () => null,
}));

vi.mock("../MainDashboard/pages/Dashboard", async () => {
	const ReactModule = await import("react");
	return {
		default: function DashboardProbe() {
			ReactModule.useEffect(() => {
				hoisted.events.push("child-mount");
			}, []);
			return ReactModule.createElement("p", null, "dashboard child");
		},
	};
});

import * as api from "../lib/api";
import { ApiError } from "../lib/api";
import ContextProvider from "../MainDashboard/contexts/ContextProvider";
import Dashv2 from "../MainDashboard/Dashv2";

function buildTree(initialEntry = "/") {
	return (
		<ContextProvider>
			<MemoryRouter initialEntries={[initialEntry]}>
				<Dashv2 />
			</MemoryRouter>
		</ContextProvider>
	);
}

function renderDash(initialEntry = "/") {
	return render(buildTree(initialEntry));
}

describe("Dashv2 auth sync gate", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		hoisted.events.length = 0;
		hoisted.auth.isAuthenticated = true;
		hoisted.auth.user = {
			sub: "auth0|a",
			email: "a@example.com",
			name: "Maya Kulkarni",
		};
		hoisted.auth.loginWithRedirect = vi.fn().mockResolvedValue(undefined);
		hoisted.auth.logout = vi.fn().mockResolvedValue(undefined);
		api.authenticate.mockReset();
		api.authenticate.mockResolvedValue({ success: true });
	});

	afterEach(() => {
		vi.clearAllMocks();
	});

	it("gates child routes until authenticate resolves and sends username only", async () => {
		let resolveAuth;
		api.authenticate.mockImplementation(() => {
			hoisted.events.push("auth-start");
			return new Promise((resolve) => {
				resolveAuth = () => {
					hoisted.events.push("auth-done");
					resolve({ success: true });
				};
			});
		});

		renderDash("/");

		expect(api.authenticate).toHaveBeenCalledTimes(1);
		const payload = api.authenticate.mock.calls[0][0];
		expect(payload).toEqual({ username: "Maya Kulkarni" });
		expect(payload).not.toHaveProperty("email");
		expect(hoisted.events).toEqual(["auth-start"]);
		expect(screen.getByLabelText("Loading")).toBeTruthy();
		expect(screen.queryByText("dashboard child")).toBeNull();

		await act(async () => {
			resolveAuth();
		});

		expect(await screen.findByText("dashboard child")).toBeTruthy();
		expect(hoisted.events).toEqual([
			"auth-start",
			"auth-done",
			"child-mount",
		]);
	});

	it("shows a visible error with Retry and mounts children only after the retry succeeds", async () => {
		api.authenticate
			.mockRejectedValueOnce(
				new ApiError({ status: 503, message: "Service unavailable" })
			)
			.mockResolvedValueOnce({ success: true });

		renderDash("/");

		expect(
			await screen.findByText("Could not sync your account")
		).toBeTruthy();
		expect(
			screen.getByText(/temporarily unavailable/i)
		).toBeTruthy();
		expect(screen.queryByText("dashboard child")).toBeNull();

		fireEvent.click(screen.getByRole("button", { name: "Retry" }));

		expect(api.authenticate).toHaveBeenCalledTimes(2);
		expect(await screen.findByText("dashboard child")).toBeTruthy();
	});

	it("maps a 400 sync failure to the missing claims message", async () => {
		api.authenticate.mockRejectedValue(
			new ApiError({ status: 400, message: "Email claim required" })
		);

		renderDash("/");

		expect(
			await screen.findByText(
				"Auth0 token is missing email or verified claims"
			)
		).toBeTruthy();
		expect(screen.queryByText("dashboard child")).toBeNull();
	});

	it("surfaces 403 and 409 sync failures without mounting children", async () => {
		api.authenticate.mockRejectedValueOnce(
			new ApiError({ status: 403, message: "Email not verified" })
		);
		const first = renderDash("/");
		expect(await screen.findByText("Email not verified")).toBeTruthy();
		expect(screen.queryByText("dashboard child")).toBeNull();
		first.unmount();

		api.authenticate.mockRejectedValueOnce(
			new ApiError({
				status: 409,
				message: "Account already linked to another identity",
			})
		);
		const second = renderDash("/");
		expect(
			await screen.findByText("Account already linked to another identity")
		).toBeTruthy();
		expect(screen.queryByText("dashboard child")).toBeNull();
		second.unmount();
	});

	it("triggers re-login from the Retry action on a 401 failure", async () => {
		api.authenticate.mockRejectedValue(
			new ApiError({ status: 401, message: "Unauthorized" })
		);

		renderDash("/");

		expect(
			await screen.findByText(/session has expired/i)
		).toBeTruthy();
		expect(screen.queryByText("dashboard child")).toBeNull();

		fireEvent.click(screen.getByRole("button", { name: "Retry" }));

		expect(hoisted.auth.loginWithRedirect).toHaveBeenCalledWith({
			appState: { returnTo: "/" },
		});
		expect(api.authenticate).toHaveBeenCalledTimes(1);
	});

	it("ignores AbortError quietly", async () => {
		const abort = new Error("Aborted");
		abort.name = "AbortError";
		api.authenticate.mockRejectedValue(abort);

		renderDash("/");

		await waitFor(() =>
			expect(api.authenticate).toHaveBeenCalledTimes(1)
		);
		expect(screen.queryByText("Could not sync your account")).toBeNull();
		expect(screen.queryByText("dashboard child")).toBeNull();
		expect(screen.getByLabelText("Loading")).toBeTruthy();
	});

	it("does not re-run sync when a fresh but equivalent user object renders", async () => {
		const { rerender } = renderDash("/");
		expect(await screen.findByText("dashboard child")).toBeTruthy();
		expect(api.authenticate).toHaveBeenCalledTimes(1);

		rerender(buildTree("/"));
		await waitFor(() =>
			expect(screen.getByText("dashboard child")).toBeTruthy()
		);
		expect(api.authenticate).toHaveBeenCalledTimes(1);
	});

	it("re-syncs when the authenticated identity changes", async () => {
		const { rerender } = renderDash("/");
		expect(await screen.findByText("dashboard child")).toBeTruthy();
		expect(api.authenticate).toHaveBeenCalledTimes(1);

		hoisted.auth.user = {
			sub: "auth0|b",
			email: "b@example.com",
			name: "Ben Buyer",
		};
		rerender(buildTree("/"));

		await waitFor(() =>
			expect(api.authenticate).toHaveBeenCalledTimes(2)
		);
		expect(api.authenticate.mock.calls[1][0]).toEqual({
			username: "Ben Buyer",
		});
		expect(await screen.findByText("dashboard child")).toBeTruthy();
	});
});
