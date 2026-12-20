import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import ContextProvider from "../MainDashboard/contexts/ContextProvider";
import ThemeSettings from "../MainDashboard/components/ThemeSettings";

describe("ThemeSettings dialog", () => {
	it("is modal and focuses the close control on mount", () => {
		render(
			<ContextProvider>
				<ThemeSettings />
			</ContextProvider>
		);

		const dialog = screen.getByRole("dialog", { name: "Theme settings" });
		expect(dialog.getAttribute("aria-modal")).toBe("true");
		expect(document.activeElement).toBe(
			screen.getByRole("button", { name: "Close theme settings" })
		);
	});
});
