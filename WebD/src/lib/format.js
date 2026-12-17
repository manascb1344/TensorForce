const LOCALE = "en-US";
const NOT_AVAILABLE = "n/a";

function toNumber(value) {
	if (value === null || value === undefined || value === "") return null;
	if (typeof value === "boolean") return null;
	const numeric = typeof value === "number" ? value : Number(value);
	return Number.isFinite(numeric) ? numeric : null;
}

function toDate(value) {
	if (value === null || value === undefined || value === "") return null;
	if (value instanceof Date) {
		return Number.isNaN(value.getTime()) ? null : value;
	}
	if (typeof value === "number") {
		const ms = Math.abs(value) < 1e12 ? value * 1000 : value;
		const parsed = new Date(ms);
		return Number.isNaN(parsed.getTime()) ? null : parsed;
	}
	const parsed = new Date(value);
	return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function number(value, options = {}) {
	const numeric = toNumber(value);
	if (numeric === null) return NOT_AVAILABLE;
	const {
		digits,
		minimumFractionDigits,
		maximumFractionDigits,
		...rest
	} = options || {};
	return new Intl.NumberFormat(LOCALE, {
		minimumFractionDigits: minimumFractionDigits ?? digits ?? 0,
		maximumFractionDigits: maximumFractionDigits ?? digits ?? 2,
		...rest,
	}).format(numeric);
}

export function currency(value, options = {}) {
	const numeric = toNumber(value);
	if (numeric === null) return NOT_AVAILABLE;
	const {
		currency: currencyCode = "USD",
		digits,
		minimumFractionDigits = digits ?? 2,
		maximumFractionDigits = digits ?? 2,
		signed = false,
		...rest
	} = options || {};
	const formatted = new Intl.NumberFormat(LOCALE, {
		style: "currency",
		currency: currencyCode,
		minimumFractionDigits,
		maximumFractionDigits,
		...rest,
	}).format(Math.abs(numeric));
	if (numeric < 0) return `-${formatted}`;
	if (signed && numeric > 0) return `+${formatted}`;
	return formatted;
}

export function percent(value, options = {}) {
	const numeric = toNumber(value);
	if (numeric === null) return NOT_AVAILABLE;
	const { digits = 2, signed = false, scale = 100 } = options || {};
	const scaled = numeric * scale;
	const display = Math.abs(scaled).toFixed(digits);
	const sign = scaled < 0 ? "-" : signed && scaled > 0 ? "+" : "";
	return `${sign}${display}%`;
}

export function signed(value, options = {}) {
	const numeric = toNumber(value);
	if (numeric === null) return NOT_AVAILABLE;
	const {
		currency: currencyCode,
		percent: asPercent = false,
		compact: asCompact = false,
		digits = 2,
	} = options || {};
	const sign = numeric > 0 ? "+" : numeric < 0 ? "-" : "";
	const magnitude = Math.abs(numeric);
	if (currencyCode) {
		return `${sign}${currency(magnitude, { currency: currencyCode })}`;
	}
	if (asPercent) return `${sign}${percent(magnitude, { digits })}`;
	if (asCompact) return `${sign}${compact(magnitude)}`;
	return `${sign}${number(magnitude, { digits })}`;
}

export function compact(value, options = {}) {
	const numeric = toNumber(value);
	if (numeric === null) return NOT_AVAILABLE;
	const {
		currency: currencyCode,
		maximumFractionDigits = 1,
		...rest
	} = options || {};
	const formatterOptions = {
		notation: "compact",
		maximumFractionDigits,
		...rest,
	};
	if (currencyCode) {
		formatterOptions.style = "currency";
		formatterOptions.currency = currencyCode;
	}
	return new Intl.NumberFormat(LOCALE, formatterOptions).format(numeric);
}

export function date(value, options = {}) {
	const parsed = toDate(value);
	if (!parsed) return NOT_AVAILABLE;
	return new Intl.DateTimeFormat(LOCALE, {
		year: "numeric",
		month: "short",
		day: "numeric",
		...options,
	}).format(parsed);
}

export function time(value, options = {}) {
	const parsed = toDate(value);
	if (!parsed) return NOT_AVAILABLE;
	return new Intl.DateTimeFormat(LOCALE, {
		hour: "numeric",
		minute: "2-digit",
		...options,
	}).format(parsed);
}

export const formatCurrency = currency;
export const formatPercent = percent;
export const formatSigned = signed;
export const formatCompact = compact;
export const formatDate = date;
export const formatTime = time;
export const formatNumber = number;

export const format = {
	currency,
	percent,
	signed,
	compact,
	date,
	time,
	number,
};

export default format;
