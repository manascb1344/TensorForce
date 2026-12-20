import React, { useContext, useEffect, useRef, useState } from "react";
import { LuSearch, LuX } from "react-icons/lu";
import { searchSymbol } from "../utils/api/stock-api";
import SearchResults from "./SearchResults";
import StockContext from "../context/StockContext";
import { Loader } from "../../../components/ui";
import { controlClasses } from "../../../components/ui/Field";

const DEBOUNCE_MS = 300;

const Search = () => {
	const { setStockSymbol } = useContext(StockContext);

	const [input, setInput] = useState("");
	const [results, setResults] = useState([]);
	const [searching, setSearching] = useState(false);
	const [searchError, setSearchError] = useState(null);
	const [open, setOpen] = useState(false);
	const [activeIndex, setActiveIndex] = useState(-1);
	const debounceRef = useRef(null);
	const abortRef = useRef(null);
	const searchIdRef = useRef(0);
	const rootRef = useRef(null);

	useEffect(
		() => () => {
			if (debounceRef.current) clearTimeout(debounceRef.current);
			if (abortRef.current) abortRef.current.abort();
		},
		[]
	);

	useEffect(() => {
		const handlePointerDown = (event) => {
			if (rootRef.current && !rootRef.current.contains(event.target)) {
				setOpen(false);
			}
		};
		document.addEventListener("mousedown", handlePointerDown);
		return () => {
			document.removeEventListener("mousedown", handlePointerDown);
		};
	}, []);

	const cancelSearch = () => {
		if (debounceRef.current) {
			clearTimeout(debounceRef.current);
			debounceRef.current = null;
		}
		if (abortRef.current) {
			abortRef.current.abort();
			abortRef.current = null;
		}
		searchIdRef.current += 1;
		setSearching(false);
	};

	const runSearch = async (query, controller, requestId) => {
		setSearching(true);
		setSearchError(null);
		setActiveIndex(-1);
		try {
			const data = await searchSymbol(query, controller.signal);
			if (controller.signal.aborted || requestId !== searchIdRef.current) {
				return;
			}
			if (
				!data ||
				typeof data !== "object" ||
				!Array.isArray(data.result)
			) {
				setResults([]);
				setOpen(false);
				setSearchError("The search response was malformed.");
				return;
			}
			const matches = data.result.slice(0, 8);
			setResults(matches);
			setOpen(matches.length > 0);
		} catch (error) {
			if (
				error?.name === "AbortError" ||
				controller.signal.aborted ||
				requestId !== searchIdRef.current
			) {
				return;
			}
			setResults([]);
			setOpen(false);
			setSearchError(
				typeof error?.message === "string" && error.message.trim()
					? error.message.trim()
					: "Symbol search failed. Try again."
			);
		} finally {
			if (requestId === searchIdRef.current) {
				setSearching(false);
			}
			if (abortRef.current === controller) {
				abortRef.current = null;
			}
		}
	};

	const handleChange = (event) => {
		const next = event.target.value;
		setInput(next);
		cancelSearch();
		setSearchError(null);
		setActiveIndex(-1);
		if (!next.trim()) {
			setResults([]);
			setOpen(false);
			return;
		}
		const controller = new AbortController();
		abortRef.current = controller;
		const requestId = searchIdRef.current;
		debounceRef.current = setTimeout(() => {
			debounceRef.current = null;
			runSearch(next.trim(), controller, requestId);
		}, DEBOUNCE_MS);
	};

	const commit = (value) => {
		const next = String(value ?? "").trim().toUpperCase();
		if (!next) return;
		cancelSearch();
		setStockSymbol(next);
		setInput("");
		setResults([]);
		setSearchError(null);
		setActiveIndex(-1);
		setOpen(false);
	};

	const handleKeyDown = (event) => {
		if (event.key === "Escape") {
			cancelSearch();
			setInput("");
			setResults([]);
			setSearchError(null);
			setOpen(false);
			setActiveIndex(-1);
			return;
		}
		if (open && results.length > 0) {
			if (event.key === "ArrowDown") {
				event.preventDefault();
				setActiveIndex((index) => (index + 1) % results.length);
				return;
			}
			if (event.key === "ArrowUp") {
				event.preventDefault();
				setActiveIndex((index) =>
					index <= 0 ? results.length - 1 : index - 1
				);
				return;
			}
			if (event.key === "Enter") {
				event.preventDefault();
				if (activeIndex >= 0 && activeIndex < results.length) {
					commit(results[activeIndex].symbol);
				} else {
					commit(input);
				}
				return;
			}
		}
		if (event.key === "Enter") {
			event.preventDefault();
			commit(input);
		}
	};

	const dropdownOpen = open && input.trim() && results.length > 0;

	return (
		<div ref={rootRef} className="relative w-full max-w-md">
			<label
				htmlFor="stock-search-input"
				className="mb-1 block text-sm font-medium text-secondary"
			>
				Search symbol
			</label>
			<div
				role="combobox"
				aria-expanded={dropdownOpen}
				aria-haspopup="listbox"
				aria-owns="stock-search-listbox"
				className="relative"
			>
				<input
					id="stock-search-input"
					type="text"
					value={input}
					onChange={handleChange}
					onKeyDown={handleKeyDown}
					placeholder="e.g. MSFT or Apple"
					aria-autocomplete="list"
					aria-controls="stock-search-listbox"
					autoComplete="off"
					className={`${controlClasses} pr-16 transition-colors duration-150 ease-out hover:border-muted`}
				/>
				<div className="absolute right-2 top-0 flex h-10 items-center gap-1">
					{searching && <Loader size="sm" />}
					{input && (
						<button
							type="button"
							aria-label="Clear search"
							onClick={() => {
								cancelSearch();
								setInput("");
								setResults([]);
								setSearchError(null);
								setOpen(false);
								setActiveIndex(-1);
							}}
							className="flex h-7 w-7 items-center justify-center rounded-md text-secondary transition-colors duration-150 ease-out hover:bg-card hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
						>
							<LuX className="h-3.5 w-3.5" />
						</button>
					)}
					<button
						type="button"
						aria-label="Run search"
						onClick={() => commit(input)}
						className="flex h-7 w-7 items-center justify-center rounded-md text-secondary transition-colors duration-150 ease-out hover:bg-card hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
					>
						<LuSearch className="h-3.5 w-3.5" />
					</button>
				</div>
			</div>
			{searchError && (
				<p
					role="alert"
					className="mt-1 text-xs text-negative"
				>
					{searchError}
				</p>
			)}
			{dropdownOpen && (
				<SearchResults
					results={results}
					activeIndex={activeIndex}
					onSelect={(symbol) => {
						commit(symbol);
					}}
				/>
			)}
		</div>
	);
};

export default Search;
