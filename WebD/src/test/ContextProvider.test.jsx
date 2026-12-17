import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import {
	ContextProvider,
	useStateContext,
} from "../MainDashboard/contexts/ContextProvider";

function Probe() {
	const ctx = useStateContext();
	return (
		<div>
			<span data-testid="mode">{ctx.currentMode}</span>
			<span data-testid="initial">{String(Boolean(ctx.initialState))}</span>
			<button
				type="button"
				onClick={() => ctx.setMode({ target: { value: "Light" } })}
			>
				toggle
			</button>
		</div>
	);
}

describe("ContextProvider", () => {
	beforeEach(() => localStorage.clear());

	it("exposes initialState and persists theme mode changes", () => {
		render(
			<ContextProvider>
				<Probe />
			</ContextProvider>
		);
		expect(screen.getByTestId("mode").textContent).toBe("Dark");
		expect(screen.getByTestId("initial").textContent).toBe("true");

		fireEvent.click(screen.getByText("toggle"));
		expect(screen.getByTestId("mode").textContent).toBe("Light");
		expect(localStorage.getItem("themeMode")).toBe("Light");
	});
});
