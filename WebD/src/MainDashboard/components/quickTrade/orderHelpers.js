export const SIDES = [
	{ value: "buy", label: "Buy" },
	{ value: "sell", label: "Sell" },
];

export const ORDER_TYPES = [
	{ value: "market", label: "Market" },
	{ value: "limit", label: "Limit" },
];

export const TIF_OPTIONS = [
	{ value: "day", label: "Day" },
	{ value: "gtc", label: "Good till canceled" },
];

export const parsePositiveInt = (value) => {
	const trimmed = String(value ?? "").trim();
	if (!/^\d+$/.test(trimmed)) return null;
	const parsed = Number.parseInt(trimmed, 10);
	return parsed >= 1 ? parsed : null;
};

export const parsePositiveNumber = (value) => {
	const trimmed = String(value ?? "").trim();
	if (!trimmed) return null;
	const parsed = Number(trimmed);
	return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

export const describeOrderError = (error) => {
	const status = error?.status;
	const message =
		typeof error?.message === "string" ? error.message.trim() : "";
	if (status === 400) {
		return "Order failed: check the symbol, quantity, and order type, then try again.";
	}
	if (status === 401) {
		return "Order failed: your session has expired. Sign in again.";
	}
	if (status === 403) {
		return "Order failed: you are not allowed to place this order.";
	}
	if (status === 409) {
		return "Order failed: set your Alpaca API credentials on the Profile page.";
	}
	if (status === 429) {
		return "Order failed: too many requests. Try again shortly.";
	}
	if (status === 502 || status === 503) {
		return "Order failed: the trading service is temporarily unavailable. Try again later.";
	}
	if (error?.kind === "timeout") {
		return "Order failed: the request timed out. Try again.";
	}
	if (error?.kind === "network") {
		return "Order failed: network error. Check your connection and try again.";
	}
	return message
		? `Order failed: ${message}`
		: "Order failed. Please try again.";
};

export const validateOrderDraft = ({
	trimmedSymbol,
	qty,
	orderType,
	limit,
}) => ({
	symbol: trimmedSymbol ? "" : "Enter a symbol.",
	quantity:
		qty === null ? "Quantity must be a whole number of at least 1." : "",
	limitPrice:
		orderType === "limit" && limit === null
			? "Limit price must be greater than 0."
			: "",
});

export const buildOrderPayload = ({
	side,
	orderType,
	timeInForce,
	trimmedSymbol,
	qty,
	limit,
}) => ({
	side,
	type: orderType,
	time_in_force: timeInForce,
	symbol: trimmedSymbol,
	qty,
	...(orderType === "limit" ? { limit_price: Number(limit) } : {}),
});
