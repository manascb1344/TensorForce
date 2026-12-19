import React, { useContext } from "react";
import StockContext from "../context/StockContext";

const SearchResults = ({ results = [], onSelect, activeIndex = -1 }) => {
	const { setStockSymbol } = useContext(StockContext);

	const pick = (symbol) => {
		if (onSelect) onSelect(symbol);
		else setStockSymbol(symbol);
	};

	return (
		<ul
			id="stock-search-listbox"
			role="listbox"
			aria-label="Symbol suggestions"
			className="absolute top-full left-0 z-40 mt-1.5 max-h-64 w-full overflow-y-auto rounded-lg border border-line bg-raised p-1 shadow-xl"
		>
			{results.map((item, index) => {
				const active = index === activeIndex;
				return (
					<li
						key={`${item.symbol}-${index}`}
						role="option"
						aria-selected={active}
						id={`stock-search-option-${index}`}
						className={`flex cursor-pointer items-baseline justify-between gap-3 rounded-md px-2.5 py-2 text-sm transition-colors duration-150 ease-out ${
							active ? "bg-card text-fg" : "text-secondary hover:bg-card hover:text-fg"
						}`}
						onClick={() => pick(item.symbol)}
					>
						<span className="font-mono font-semibold text-fg">
							{item.symbol}
						</span>
						<span className="min-w-0 truncate text-right">
							{item.description || "n/a"}
						</span>
					</li>
				);
			})}
		</ul>
	);
};

export default SearchResults;
