import React, { useEffect, useRef, useState } from "react";

const TradingViewEmbed = ({
	symbol,
	theme = "dark",
	interval = "D",
	height = 480,
	title = "TradingView chart",
	className = "",
}) => {
	const containerRef = useRef(null);
	const [failed, setFailed] = useState(false);

	useEffect(() => {
		const container = containerRef.current;
		if (!container || !symbol) {
			setFailed(true);
			return undefined;
		}

		setFailed(false);
		const wrapper = document.createElement("div");
		wrapper.className = "tradingview-widget-container__widget";
		wrapper.style.height = "100%";
		wrapper.style.width = "100%";

		const script = document.createElement("script");
		script.src =
			"https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
		script.type = "text/javascript";
		script.async = true;
		script.textContent = JSON.stringify({
			autosize: false,
			width: "100%",
			height,
			symbol,
			interval,
			timezone: "Etc/UTC",
			theme,
			style: "1",
			locale: "en",
			enable_publishing: false,
			allow_symbol_change: true,
			support_host: "https://www.tradingview.com",
		});
		script.onerror = () => setFailed(true);

		container.replaceChildren(wrapper, script);

		return () => {
			container.replaceChildren();
		};
	}, [symbol, theme, interval, height]);

	if (!symbol || failed) {
		return (
			<div
				role="status"
				style={{ height }}
				className={`flex flex-col items-center justify-center gap-2 rounded-lg border border-line bg-card p-8 text-center ${className}`.trim()}
			>
				<p className="font-medium text-fg">Chart unavailable</p>
				<p className="text-sm text-secondary">
					{symbol
						? "The chart provider could not be loaded."
						: "No symbol selected."}
				</p>
			</div>
		);
	}

	return (
		<div
			ref={containerRef}
			title={title}
			aria-label={title}
			role="img"
			style={{ height }}
			className={`tradingview-widget-container w-full overflow-hidden rounded-lg border border-line bg-card ${className}`.trim()}
		/>
	);
};

export default TradingViewEmbed;
