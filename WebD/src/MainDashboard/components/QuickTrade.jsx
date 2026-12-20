import React, { useState } from "react";
import { toast } from "react-toastify";
import * as api from "../../lib/api";
import { currency } from "../../lib/format";
import { Button, Field, controlClasses } from "../../components/ui";
import {
	ORDER_TYPES,
	SIDES,
	TIF_OPTIONS,
	buildOrderPayload,
	describeOrderError,
	parsePositiveInt,
	parsePositiveNumber,
	validateOrderDraft,
} from "./quickTrade/orderHelpers";
import { useLatestBar } from "./quickTrade/useLatestBar";

const QuickTrade = () => {
	const [side, setSide] = useState("buy");
	const [symbol, setSymbol] = useState("");
	const [orderType, setOrderType] = useState("market");
	const [limitPrice, setLimitPrice] = useState("");
	const [quantity, setQuantity] = useState("1");
	const [timeInForce, setTimeInForce] = useState("day");
	const [pending, setPending] = useState(false);
	const [touched, setTouched] = useState({});
	const [submitted, setSubmitted] = useState(false);

	const trimmedSymbol = symbol.trim().toUpperCase();
	const qty = parsePositiveInt(quantity);
	const limit = parsePositiveNumber(limitPrice);
	const { bar, barLoading, barError } = useLatestBar(trimmedSymbol);

	const barPrice = Number(bar?.c);
	const hasPrice = Number.isFinite(barPrice) && barPrice > 0;
	const estimatedCost = hasPrice && qty ? barPrice * qty : null;

	const errors = validateOrderDraft({
		trimmedSymbol,
		qty,
		orderType,
		limit,
	});

	const showError = (key) =>
		submitted || touched[key] ? errors[key] : "";

	const invalid = Object.values(errors).some(Boolean);

	const submitOrder = async () => {
		setPending(true);
		try {
			await api.submitOrder(
				buildOrderPayload({
					side,
					orderType,
					timeInForce,
					trimmedSymbol,
					qty,
					limit,
				})
			);
			toast.success(
				`${side === "buy" ? "Buy" : "Sell"} order for ${qty} ${trimmedSymbol} submitted.`
			);
			setQuantity("1");
			if (orderType === "limit") setLimitPrice("");
		} catch (error) {
			toast.error(describeOrderError(error));
		} finally {
			setPending(false);
		}
	};

	const handleSubmit = (event) => {
		event.preventDefault();
		setSubmitted(true);
		if (!invalid && !pending) {
			void submitOrder();
		}
	};

	return (
		<section
			aria-labelledby="quick-trade-title"
			className="flex min-w-0 flex-col gap-4 rounded-lg border border-line bg-card p-4"
		>
			<h2 id="quick-trade-title" className="text-lg font-semibold text-fg">
				Quick trade
			</h2>

			<div
				role="group"
				aria-label="Order side"
				className="grid grid-cols-2 gap-2"
			>
				{SIDES.map((option) => (
					<Button
						key={option.value}
						variant="secondary"
						aria-pressed={side === option.value}
						onClick={() => setSide(option.value)}
						className={
							side === option.value
								? "border-accent text-accent"
								: ""
						}
					>
						{option.label}
					</Button>
				))}
			</div>

			<form onSubmit={handleSubmit} className="flex min-w-0 flex-col gap-3">
				<Field label="Symbol" htmlFor="qt-symbol" error={showError("symbol")}>
					<input
						id="qt-symbol"
						className={controlClasses}
						type="text"
						autoCapitalize="characters"
						autoComplete="off"
						spellCheck={false}
						value={symbol}
						placeholder="AAPL"
						onChange={(event) => setSymbol(event.target.value)}
						onBlur={() => setTouched((t) => ({ ...t, symbol: true }))}
					/>
				</Field>

				<Field label="Order type" htmlFor="qt-order-type">
					<select
						id="qt-order-type"
						className={controlClasses}
						value={orderType}
						onChange={(event) => setOrderType(event.target.value)}
					>
						{ORDER_TYPES.map((option) => (
							<option key={option.value} value={option.value}>
								{option.label}
							</option>
						))}
					</select>
				</Field>

				{orderType === "limit" && (
					<Field
						label="Limit price"
						htmlFor="qt-limit-price"
						error={showError("limitPrice")}
					>
						<input
							id="qt-limit-price"
							className={controlClasses}
							type="number"
							inputMode="decimal"
							min="0"
							step="any"
							value={limitPrice}
							placeholder="0.00"
							onChange={(event) => setLimitPrice(event.target.value)}
							onBlur={() => setTouched((t) => ({ ...t, limitPrice: true }))}
						/>
					</Field>
				)}

				<Field label="Quantity" htmlFor="qt-quantity" error={showError("quantity")}>
					<input
						id="qt-quantity"
						className={controlClasses}
						type="number"
						inputMode="numeric"
						min="1"
						step="1"
						value={quantity}
						placeholder="1"
						onChange={(event) => setQuantity(event.target.value)}
						onBlur={() => setTouched((t) => ({ ...t, quantity: true }))}
					/>
				</Field>

				<Field label="Time in force" htmlFor="qt-tif">
					<select
						id="qt-tif"
						className={controlClasses}
						value={timeInForce}
						onChange={(event) => setTimeInForce(event.target.value)}
					>
						{TIF_OPTIONS.map((option) => (
							<option key={option.value} value={option.value}>
								{option.label}
							</option>
						))}
					</select>
				</Field>

				<div className="flex items-baseline justify-between gap-2">
					<p className="text-sm text-secondary">Estimated cost</p>
					<p className="num text-sm font-semibold text-fg">
						{hasPrice
							? currency(estimatedCost)
							: "n/a"}
					</p>
				</div>
				<p className="text-xs text-muted" aria-live="polite">
					{barError ? (
						<span role="alert" className="text-negative">
							Could not load price: {barError}
						</span>
					) : trimmedSymbol ? (
						hasPrice ? (
							`Latest trade price ${currency(barPrice)}`
						) : barLoading ? (
							"Loading latest price…"
						) : (
							"No price data yet"
						)
					) : (
						"Enter a symbol to see an estimate"
					)}
				</p>

				<Button
					type="submit"
					variant="primary"
					loading={pending}
					disabled={pending}
				>
					{`Place ${side} order`}
				</Button>
			</form>
		</section>
	);
};

export default QuickTrade;
