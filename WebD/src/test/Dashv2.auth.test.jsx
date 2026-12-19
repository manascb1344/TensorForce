import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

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
			return ReactModule.createElement("p", null, "dashboard child");
		},
	};
});

import * as api from "../lib/api";
import ContextProvider from "../MainDashboard/contexts/ContextProvider";
import Dashv2 from "../MainDashboard/Dashv2";

function renderDash(initialEntry = "/") {
	return render(
		<ContextProvider>
			<MemoryRouter initialEntries={[initialEntry]}>
				<Dashv2 />
			</MemoryRouter>
		</ContextProvider>
	);
}

describe("Dashv2 route rendering", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		api.authenticate.mockReset();
	});

	it("renders the dashboard route immediately without blocking on authenticate", async () => {
		renderDash("/");

		expect(await screen.findByText("dashboard child")).toBeTruthy();
		expect(api.authenticate).not.toHaveBeenCalled();
	});

	it("renders the dashboard route at /dashboard immediately", async () => {
		renderDash("/dashboard");

		expect(await screen.findByText("dashboard child")).toBeTruthy();
		expect(api.authenticate).not.toHaveBeenCalled();
	});
});
