import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../auth/AuthProvider", () => ({
	useAuth0: () => ({
		user: { name: "Maya Kulkarni", email: "a@example.com" },
		logout: vi.fn(),
	}),
}));

import ContextProvider from "../MainDashboard/contexts/ContextProvider";
import Navbar from "../MainDashboard/components/Navbar";

describe("Navbar user menu", () => {
	it("exposes an accessible name for the user menu toggle", () => {
		render(
			<ContextProvider>
				<MemoryRouter>
					<Navbar />
				</MemoryRouter>
			</ContextProvider>
		);

		expect(
			screen.getByRole("button", { name: "Open user menu" })
		).toBeTruthy();
	});
});
