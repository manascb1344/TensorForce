import React from "react";
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import TradingViewEmbed from "../components/ui/TradingViewEmbed";

describe("TradingViewEmbed", () => {
	it("passes explicit container dimensions to the TradingView script", () => {
		const { container } = render(
			<TradingViewEmbed symbol="MSFT" height={520} />
		);

		const script = container.querySelector(
			".tradingview-widget-container script"
		);
		expect(script).toBeTruthy();
		const options = JSON.parse(script.textContent);
		expect(options.width).toBe("100%");
		expect(options.height).toBe(520);
		expect(options.autosize).toBe(false);
	});
});
