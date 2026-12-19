import React, { useContext, useState } from "react";
import { toast } from "react-toastify";
import { submitOrder } from "../../../lib/api";
import { Button, Field, controlClasses } from "../../../components/ui";
import Search from "./Search";
import StockContext from "../context/StockContext";

const quantityErrorFor = (raw) => {
	const trimmed = String(raw ?? "").trim();
	if (!trimmed) return "Enter a quantity.";
	const parsed = Number(trimmed);
	if (!Number.isInteger(parsed) || parsed <= 0) {
		return "Quantity must be a whole number greater than zero.";
	}
	return null;
};

const Header = ({ name }) => {
	const { stockSymbol } = useContext(StockContext);
	const normalizedSymbol = String(stockSymbol ?? "").trim().toUpperCase();
	const [side, setSide] = useState("buy");
	const [quantity, setQuantity] = useState("");
	const [error, setError] = useState(null);
	const [pending, setPending] = useState(false);

	const validationError = quantityErrorFor(quantity);
	const disabled = Boolean(validationError) || pending;

	const handleQuantityChange = (event) => {
		const next = event.target.value;
		setQuantity(next);
		setError(quantityErrorFor(next));
	};

	const placeOrder = async (nextSide) => {
		const invalid = quantityErrorFor(quantity);
		if (invalid) {
			setError(invalid);
			return;
		}
		if (pending) return;
		setPending(true);
		try {
			await submitOrder({
				side: nextSide,
				type: "market",
				time_in_force: "day",
				symbol: normalizedSymbol,
				qty: Number(String(quantity).trim()),
			});
			toast.success(
				`${nextSide === "buy" ? "Buy" : "Sell"} order for ${normalizedSymbol} placed.`
			);
			setQuantity("");
			setError(null);
		} catch (err) {
			toast.error(
				err && err.message
					? `Order failed: ${err.message}`
					: "Order failed. Please try again."
			);
		} finally {
			setPending(false);
		}
	};

	const handleSubmit = (event) => {
		event.preventDefault();
		placeOrder(side);
	};

	return (
		<section className="rounded-lg border border-line bg-card">
			<div className="flex flex-col gap-5 p-4 sm:p-5 lg:flex-row lg:items-start lg:justify-between lg:gap-6">
				<div className="min-w-0 flex-1 lg:max-w-md">
					<Search />
					<p className="mt-2.5 truncate text-sm text-secondary">
						{name || "n/a"}
					</p>
				</div>
				<form
					onSubmit={handleSubmit}
					className="flex w-full flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-start lg:w-auto lg:shrink-0 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0"
				>
					<div
						role="group"
						aria-label="Order side"
						className="grid grid-cols-2 gap-1 rounded-md border border-line bg-deep p-[3px] sm:mt-6 sm:w-36 sm:shrink-0"
					>
						{["buy", "sell"].map((value) => (
							<button
								key={value}
								type="button"
								aria-pressed={side === value}
								onClick={() => setSide(value)}
								className={`h-8 rounded border text-sm font-medium capitalize transition-colors duration-150 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
									side === value
										? "border-accent bg-raised text-fg"
										: "border-transparent text-secondary hover:bg-card hover:text-fg"
								}`}
							>
								{value}
							</button>
						))}
					</div>
					<Field
						label={`Quantity (${normalizedSymbol})`}
						htmlFor="order-quantity"
						error={error || undefined}
						className="sm:w-36 sm:shrink-0"
					>
						<input
							id="order-quantity"
							type="number"
							min="1"
							step="1"
							inputMode="numeric"
							placeholder="0"
							value={quantity}
							onChange={handleQuantityChange}
							className={controlClasses}
						/>
					</Field>
					<Button
						type="submit"
						variant={side === "buy" ? "primary" : "secondary"}
						disabled={disabled}
						loading={pending}
						className="w-full sm:mt-6 sm:w-auto sm:shrink-0"
					>
						{side === "buy" ? "Buy" : "Sell"} {normalizedSymbol}
					</Button>
				</form>
			</div>
		</section>
	);
};

export default Header;
