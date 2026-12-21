import React, { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, waitFor } from "@testing-library/react";

const { state } = vi.hoisted(() => ({
	state: {
		audience: "https://tensorforce-api",
		isAuthenticated: true,
		getAccessTokenSilently: null,
		loginWithRedirect: null,
	},
}));

vi.mock("../config.js", () => ({
	get auth0Audience() {
		return state.audience;
	},
}));

vi.mock("../auth/AuthProvider", () => ({
	useAuth0: () => ({
		isAuthenticated: state.isAuthenticated,
		getAccessTokenSilently: state.getAccessTokenSilently,
		loginWithRedirect: state.loginWithRedirect,
	}),
}));

import {
	getAuthToken,
	notifyUnauthorized,
	refreshAuthToken,
	resetAuthTokenHandlers,
	setAuthTokenHandlers,
} from "../lib/authToken.js";
import AuthTokenBridge from "../components/AuthTokenBridge.jsx";

describe("authToken registry", () => {
	beforeEach(() => {
		resetAuthTokenHandlers();
		state.audience = "https://tensorforce-api";
		state.isAuthenticated = true;
		state.getAccessTokenSilently = vi.fn().mockResolvedValue("token-1");
		state.loginWithRedirect = vi.fn().mockResolvedValue(undefined);
		window.history.replaceState({}, "", "/");
	});

	afterEach(() => {
		resetAuthTokenHandlers();
		vi.clearAllMocks();
	});

	it("returns null when no handlers are registered", async () => {
		await expect(getAuthToken()).resolves.toBeNull();
		await expect(refreshAuthToken()).resolves.toBeNull();
	});

	it("returns the registered token and null for empty or failed tokens", async () => {
		const getAccessTokenSilently = vi.fn().mockResolvedValue("token-1");
		setAuthTokenHandlers({ getAccessTokenSilently });

		await expect(getAuthToken()).resolves.toBe("token-1");

		getAccessTokenSilently.mockResolvedValueOnce("");
		await expect(getAuthToken()).resolves.toBeNull();

		getAccessTokenSilently.mockRejectedValueOnce(
			new Error("login_required")
		);
		await expect(getAuthToken()).resolves.toBeNull();

		resetAuthTokenHandlers();
		await expect(getAuthToken()).resolves.toBeNull();
	});

	it("shares one in-flight refresh and allows a later refresh", async () => {
		let resolveRefresh;
		const getAccessTokenSilently = vi.fn((options) => {
			if (options?.cacheMode === "off") {
				return new Promise((resolve) => {
					resolveRefresh = resolve;
				});
			}
			return Promise.resolve("cached-token");
		});
		setAuthTokenHandlers({ getAccessTokenSilently });

		const first = refreshAuthToken();
		const second = refreshAuthToken();
		expect(getAccessTokenSilently).toHaveBeenCalledTimes(1);
		expect(getAccessTokenSilently).toHaveBeenCalledWith({ cacheMode: "off" });

		resolveRefresh("fresh-token");
		await expect(first).resolves.toBe("fresh-token");
		await expect(second).resolves.toBe("fresh-token");

		getAccessTokenSilently.mockResolvedValueOnce("next-token");
		await expect(refreshAuthToken()).resolves.toBe("next-token");
		expect(getAccessTokenSilently).toHaveBeenCalledTimes(2);
	});

	it("dedupes login notifications until handlers are replaced", () => {
		const loginWithRedirect = vi.fn().mockResolvedValue(undefined);
		setAuthTokenHandlers({ loginWithRedirect });

		notifyUnauthorized();
		notifyUnauthorized();
		expect(loginWithRedirect).toHaveBeenCalledTimes(1);

		resetAuthTokenHandlers();
		setAuthTokenHandlers({ loginWithRedirect });
		notifyUnauthorized();
		expect(loginWithRedirect).toHaveBeenCalledTimes(2);
	});
});

describe("AuthTokenBridge", () => {
	beforeEach(() => {
		resetAuthTokenHandlers();
		state.audience = "https://tensorforce-api";
		state.isAuthenticated = true;
		state.getAccessTokenSilently = vi.fn((options) => {
			if (options?.cacheMode === "off") {
				return Promise.resolve("token-2");
			}
			return Promise.resolve("token-1");
		});
		state.loginWithRedirect = vi.fn().mockResolvedValue(undefined);
		window.history.replaceState({}, "", "/");
	});

	afterEach(() => {
		resetAuthTokenHandlers();
		vi.clearAllMocks();
	});

	it("registers handlers only when authenticated and wires redirect returnTo", async () => {
		window.history.replaceState(
			{},
			"",
			"/dashboardv2/profile?tab=keys"
		);
		render(React.createElement(AuthTokenBridge));

		await expect(getAuthToken()).resolves.toBe("token-1");
		expect(state.getAccessTokenSilently).toHaveBeenNthCalledWith(1);

		await expect(refreshAuthToken()).resolves.toBe("token-2");
		expect(state.getAccessTokenSilently).toHaveBeenNthCalledWith(2, {
			cacheMode: "off",
		});

		notifyUnauthorized();
		expect(state.loginWithRedirect).toHaveBeenCalledWith({
			appState: { returnTo: "/dashboardv2/profile?tab=keys" },
		});
	});

	it("registers before child passive effects fetch", async () => {
		let seenToken = "unset";
		const Child = () => {
			useEffect(() => {
				getAuthToken().then((token) => {
					seenToken = token;
				});
			}, []);
			return null;
		};

		render(
			React.createElement(
				React.Fragment,
				null,
				React.createElement(AuthTokenBridge),
				React.createElement(Child)
			)
		);

		await waitFor(() => expect(seenToken).toBe("token-1"));
	});

	it("clears handlers when unauthenticated", async () => {
		state.isAuthenticated = false;
		render(React.createElement(AuthTokenBridge));

		await expect(getAuthToken()).resolves.toBeNull();
		expect(state.getAccessTokenSilently).not.toHaveBeenCalled();
	});

	it("does not acquire or attach a token when auth0Audience is empty", async () => {
		state.audience = "";
		render(React.createElement(AuthTokenBridge));

		await expect(getAuthToken()).resolves.toBeNull();
		expect(state.getAccessTokenSilently).not.toHaveBeenCalled();
	});

	it("resets handlers on unmount", async () => {
		const { unmount } = render(React.createElement(AuthTokenBridge));
		await expect(getAuthToken()).resolves.toBe("token-1");

		unmount();
		await expect(getAuthToken()).resolves.toBeNull();
	});
});
