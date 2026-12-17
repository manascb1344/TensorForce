const NOT_AVAILABLE = "n/a";

function toNumber(value) {
	if (value === null || value === undefined || value === "") return null;
	if (typeof value === "boolean") return null;
	const numeric = typeof value === "number" ? value : Number(value);
	return Number.isFinite(numeric) ? numeric : null;
}

function toFinite(value, fallback = 0) {
	const numeric = toNumber(value);
	return numeric === null ? fallback : numeric;
}

function toDate(value) {
	if (value === null || value === undefined || value === "") return null;
	if (value instanceof Date) {
		return Number.isNaN(value.getTime()) ? null : value;
	}
	const raw =
		typeof value === "number" && Math.abs(value) < 1e12
			? value * 1000
			: value;
	const parsed = new Date(raw);
	return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function positiveExposure(position = {}) {
	if (!position || typeof position !== "object") return 0;
	const costBasis = toNumber(
		position.costBasis !== undefined ? position.costBasis : position.cost_basis
	);
	if (costBasis !== null && costBasis !== 0) return Math.abs(costBasis);
	const qty = toNumber(
		position.quantity !== undefined ? position.quantity : position.qty
	);
	const avgEntry = toNumber(
		position.avgEntryPrice !== undefined
			? position.avgEntryPrice
			: position.avg_entry_price
	);
	if (qty === null || avgEntry === null) return 0;
	return Math.abs(qty) * Math.abs(avgEntry);
}

export function mapPosition(raw = {}) {
	const source = raw && typeof raw === "object" ? raw : {};
	const signedQty = toFinite(source.qty ?? source.quantity, 0);
	const quantity = Math.abs(signedQty);
	const rawSide =
		typeof source.side === "string" ? source.side.toLowerCase() : "";
	const side = rawSide || (signedQty < 0 ? "short" : "long");
	const avgEntryPrice = toFinite(
		source.avg_entry_price ?? source.avgEntryPrice,
		0
	);
	const currentPrice = toFinite(
		source.current_price ?? source.currentPrice,
		0
	);
	const costBasis = toFinite(
		source.cost_basis ?? source.costBasis,
		quantity * avgEntryPrice
	);
	return {
		id: source.asset_id ?? source.symbol ?? "",
		symbol: source.symbol ?? "",
		qty: signedQty,
		quantity,
		side,
		avgEntryPrice,
		currentPrice,
		marketValue: toFinite(source.market_value ?? source.marketValue, 0),
		costBasis: Math.abs(costBasis),
		exposure: positiveExposure(source),
		unrealizedPl: toFinite(source.unrealized_pl ?? source.unrealizedPl, 0),
		unrealizedPlPct: toFinite(
			source.unrealized_plpc ?? source.unrealizedPlPct,
			0
		),
		changeToday: toFinite(source.change_today ?? source.changeToday, 0),
		raw: source,
	};
}

export function mapOrder(raw = {}) {
	const source = raw && typeof raw === "object" ? raw : {};
	return {
		id: source.id ?? "",
		symbol: source.symbol ?? "",
		side:
			typeof source.side === "string"
				? source.side.toLowerCase()
				: "",
		type: String(source.type ?? source.order_type ?? "").toLowerCase(),
		qty: toFinite(source.qty ?? source.quantity, 0),
		filledQty: toFinite(source.filled_qty ?? source.filledQty, 0),
		filledAvgPrice: toNumber(
			source.filled_avg_price ?? source.filledAvgPrice
		),
		limitPrice: toNumber(source.limit_price ?? source.limitPrice),
		status:
			typeof source.status === "string"
				? source.status.toLowerCase()
				: "",
		timeInForce: source.time_in_force ?? source.timeInForce ?? "",
		createdAt: toDate(source.created_at ?? source.createdAt),
		filledAt: toDate(source.filled_at ?? source.filledAt),
		updatedAt: toDate(source.updated_at ?? source.updatedAt),
		raw: source,
	};
}

function mapSingleActivity(raw) {
	if (!raw || typeof raw !== "object") return null;
	const activityType = String(
		raw.activity_type ?? raw.type ?? ""
	).toUpperCase();
	if (activityType !== "FILL") return null;
	return {
		id: raw.id ?? "",
		orderId: raw.order_id ?? null,
		symbol: raw.symbol ?? "",
		side:
			typeof raw.side === "string" ? raw.side.toLowerCase() : "",
		qty: Math.abs(toFinite(raw.qty ?? raw.quantity, 0)),
		price: toFinite(raw.price, 0),
		type: "FILL",
		transactionTime: toDate(
			raw.transaction_time ?? raw.transactionTime
		),
		raw,
	};
}

export function mapActivity(input) {
	if (Array.isArray(input)) {
		return input.map(mapSingleActivity).filter(Boolean);
	}
	return mapSingleActivity(input);
}

export function normalizeSentiment(value) {
	if (value === null || value === undefined || value === "") return null;
	const numeric =
		typeof value === "number"
			? value
			: Number.parseFloat(String(value).trim());
	if (!Number.isFinite(numeric)) return null;
	const scaled =
		numeric > 1
			? Math.round((numeric / 100) * 1e6) / 1e6
			: numeric;
	return Math.min(1, Math.max(0, scaled));
}

export function getModelMetric(model, metricName) {
	const metrics = Array.isArray(model)
		? model
		: Array.isArray(model?.performance_metrics)
		? model.performance_metrics
		: [];
	const target = String(metricName ?? "").toLowerCase();
	const metric = metrics.find((entry) => {
		if (!entry || typeof entry !== "object") return false;
		const name = String(
			entry.metric_name ?? entry.name ?? entry.metric ?? ""
		).toLowerCase();
		return name === target;
	});
	if (!metric) return NOT_AVAILABLE;
	const value = metric.value ?? metric.metric_value;
	if (value === null || value === undefined || value === "") {
		return NOT_AVAILABLE;
	}
	const numeric = Number(value);
	return Number.isFinite(numeric) ? numeric : String(value);
}

export function normalizeNewsItem(item = {}, index = 0) {
	const source = item && typeof item === "object" ? item : {};
	const rawImages = Array.isArray(source.images) ? source.images : [];
	const images = rawImages
		.filter(
			(image) =>
				image && typeof image.url === "string" && image.url.trim()
		)
		.map((image) => ({
			url: image.url.trim(),
			size: typeof image.size === "string" ? image.size : "",
		}));
	const thumb =
		images.find((image) => image.size === "thumb") ||
		images[0] ||
		null;
	const rawSymbols = Array.isArray(source.symbols) ? source.symbols : [];
	const symbols = rawSymbols
		.map((symbol) => (typeof symbol === "string" ? symbol.trim() : ""))
		.filter(Boolean);
	const url = typeof source.url === "string" ? source.url.trim() : "";
	const createdAt = toDate(source.created_at ?? source.createdAt);
	const updatedAt = toDate(source.updated_at ?? source.updatedAt);
	return {
		id: source.id ?? (url || `news-${index}`),
		headline:
			typeof source.headline === "string" && source.headline.trim()
				? source.headline.trim()
				: "Untitled",
		summary:
			typeof source.summary === "string" ? source.summary.trim() : "",
		author:
			typeof source.author === "string" && source.author.trim()
				? source.author.trim()
				: NOT_AVAILABLE,
		source:
			typeof source.source === "string" && source.source.trim()
				? source.source.trim()
				: NOT_AVAILABLE,
		symbols,
		url,
		imageUrl: thumb ? thumb.url : null,
		image: thumb ? thumb.url : null,
		images,
		createdAt,
		updatedAt,
		date: createdAt,
		raw: source,
	};
}

export function heatmapClassIndex(value, maxAbs) {
	const numeric = toNumber(value);
	if (numeric === null || numeric === 0) return 0;
	const maximum = Math.abs(toFinite(maxAbs, 0));
	if (maximum <= 0) return 0;
	const ratio = Math.min(1, Math.abs(numeric) / maximum);
	return Math.min(4, Math.max(1, Math.ceil(ratio * 4)));
}
