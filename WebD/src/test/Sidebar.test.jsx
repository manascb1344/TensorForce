import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ContextProvider from "../MainDashboard/contexts/ContextProvider";
import Sidebar from "../MainDashboard/components/Sidebar";

function renderSidebar(path) {
	return render(
		<ContextProvider>
			<MemoryRouter initialEntries={[path]}>
				<Sidebar />
			</MemoryRouter>
		</ContextProvider>
	);
}

describe("Sidebar navigation active state", () => {
	it("marks Dashboard active on the dashboard root alias", () => {
		renderSidebar("/dashboardv2");

		const link = screen.getByRole("link", { name: "Dashboard" });
		expect(link.getAttribute("aria-current")).toBe("page");
		expect(link.className).toContain("bg-raised");
	});

	it("marks Dashboard active on the dashboard child route", () => {
		renderSidebar("/dashboardv2/dashboard");

		const link = screen.getByRole("link", { name: "Dashboard" });
		expect(link.getAttribute("aria-current")).toBe("page");
		expect(link.className).toContain("bg-raised");
	});

	it("does not mark Dashboard active on sibling dashboard routes", () => {
		renderSidebar("/dashboardv2/news");

		expect(
			screen.getByRole("link", { name: "Dashboard" }).getAttribute("aria-current")
		).toBeNull();
		expect(
			screen.getByRole("link", { name: "News" }).getAttribute("aria-current")
		).toBe("page");
	});

	it("does not leak a custom isActive attribute to DOM navigation links", () => {
		renderSidebar("/dashboardv2/positions");

		for (const link of screen.getAllByRole("link")) {
			expect(link.hasAttribute("isactive")).toBe(false);
		}
	});
});
