import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mockUseAuth0 = vi.fn();
vi.mock("../auth/AuthProvider", () => ({
	useAuth0: () => mockUseAuth0(),
}));

import Login from "../Login/Login";

function renderLogin(initialEntries = ["/login"]) {
	return render(
		<MemoryRouter initialEntries={initialEntries}>
			<Login />
		</MemoryRouter>
	);
}

describe("Login auth actions", () => {
	beforeEach(() => {
		mockUseAuth0.mockReset();
	});

	afterEach(() => {
		mockUseAuth0.mockReset();
	});

	it("calls logout with logoutParams.returnTo for authenticated users", () => {
		const logout = vi.fn();
		mockUseAuth0.mockReturnValue({
			isAuthenticated: true,
			isLoading: false,
			user: { name: "Maya Kulkarni", email: "maya@example.com" },
			loginWithRedirect: vi.fn(),
			logout,
		});

		renderLogin();
		fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

		expect(logout).toHaveBeenCalledTimes(1);
		expect(logout).toHaveBeenCalledWith({
			logoutParams: { returnTo: window.location.origin },
		});
	});

	it("calls loginWithRedirect for unauthenticated users", () => {
		const loginWithRedirect = vi.fn();
		mockUseAuth0.mockReturnValue({
			isAuthenticated: false,
			isLoading: false,
			user: undefined,
			loginWithRedirect,
			logout: vi.fn(),
		});

		renderLogin();
		fireEvent.click(
			screen.getByRole("button", { name: "Continue with Auth0" })
		);

		expect(loginWithRedirect).toHaveBeenCalledTimes(1);
		expect(loginWithRedirect).toHaveBeenCalledWith({
			appState: { returnTo: "/dashboardv2" },
		});
	});

	it("returns to the redirect path stored in router state after login", () => {
		const loginWithRedirect = vi.fn();
		mockUseAuth0.mockReturnValue({
			isAuthenticated: false,
			isLoading: false,
			user: undefined,
			loginWithRedirect,
			logout: vi.fn(),
		});

		renderLogin([
			{
				pathname: "/login",
				state: { from: { pathname: "/dashboardv2/profile" } },
			},
		]);
		fireEvent.click(
			screen.getByRole("button", { name: "Continue with Auth0" })
		);

		expect(loginWithRedirect).toHaveBeenCalledWith({
			appState: { returnTo: "/dashboardv2/profile" },
		});
	});

	it("shows the loading state while Auth0 resolves", () => {
		mockUseAuth0.mockReturnValue({
			isAuthenticated: false,
			isLoading: true,
			user: undefined,
			loginWithRedirect: vi.fn(),
			logout: vi.fn(),
		});

		renderLogin();

		expect(screen.getByText("Checking your session")).toBeTruthy();
		expect(
			screen.queryByRole("button", { name: "Continue with Auth0" })
		).toBeNull();
	});
});
