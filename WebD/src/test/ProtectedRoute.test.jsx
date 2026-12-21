import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mockUseAuth0 = vi.fn();
vi.mock("../auth/AuthProvider", () => ({
	useAuth0: () => mockUseAuth0(),
}));

import { ProtectedRoute } from "../components/ProtectedRoute";

function renderAt(path) {
	return render(
		<MemoryRouter initialEntries={[path]}>
			<Routes>
				<Route path="/login" element={<div>login page</div>} />
				<Route
					path="/protected"
					element={<ProtectedRoute element={<div>secret area</div>} />}
				/>
			</Routes>
		</MemoryRouter>
	);
}

describe("ProtectedRoute", () => {
	beforeEach(() => mockUseAuth0.mockReset());

	it("redirects unauthenticated visitors to /login", () => {
		mockUseAuth0.mockReturnValue({ user: undefined, isAuthenticated: false });
		renderAt("/protected");
		expect(screen.getByText("login page")).toBeTruthy();
	});

	it("renders the protected element when authenticated", () => {
		mockUseAuth0.mockReturnValue({
			user: { name: "Test User" },
			isAuthenticated: true,
		});
		renderAt("/protected");
		expect(screen.getByText("secret area")).toBeTruthy();
	});
});
