import React from "react";
import { useStateContext } from "../../contexts/ContextProvider";
import TradingViewEmbed from "../../../components/ui/TradingViewEmbed";
import StockContext from "../context/StockContext";

const Chart = () => {
	const { currentMode } = useStateContext();
	const { stockSymbol } = React.useContext(StockContext);

	return (
		<TradingViewEmbed
			symbol={stockSymbol}
			theme={currentMode === "Light" ? "light" : "dark"}
			height={480}
			title={`${stockSymbol} chart`}
		/>
	);
};

export default Chart;
