import React, { useContext } from "react";
import { useStateContext } from "../../contexts/ContextProvider";
import StockContext from "../context/StockContext";
import TradingViewWidget, { Themes } from "react-tradingview-widget";

const Chart = () => {
	const { currentMode } = useStateContext();
	const { stockSymbol } = useContext(StockContext);

	return (
		<div>
			<TradingViewWidget
				symbol={stockSymbol}
				theme={currentMode === "Dark" ? Themes.DARK : Themes.LIGHT}
				locale="in"
				height={750}
				width="full"
			/>
		</div>
	);
};

export default Chart;
