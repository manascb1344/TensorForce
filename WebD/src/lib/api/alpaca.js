import { backendRequest } from "./client.js";
import {
	cleanParams,
	jsonRequestInit,
	splitParamsOptions,
	toRequestInit,
} from "./requestOptions.js";

export function getAccount(options) {
	return backendRequest(
		"/api/alpaca/account",
		toRequestInit(options)
	);
}

export function getClock(options) {
	return backendRequest("/api/alpaca/clock", toRequestInit(options));
}

export function getPositions(options) {
	return backendRequest(
		"/api/alpaca/positions",
		toRequestInit(options)
	);
}

export function getOrders(params = {}, options) {
	const [queryParams, requestOptions] = splitParamsOptions(
		params,
		options
	);
	const query = new URLSearchParams(
		cleanParams({ status: "all", limit: 100, ...queryParams })
	);
	return backendRequest(
		`/api/alpaca/orders?${query.toString()}`,
		toRequestInit(requestOptions)
	);
}

export function submitOrder(body, options) {
	return backendRequest(
		"/api/alpaca/orders",
		jsonRequestInit("POST", body, options)
	);
}

export const postOrder = submitOrder;

export function getActivities(params = {}, options) {
	const [queryParams, requestOptions] = splitParamsOptions(
		params,
		options
	);
	const {
		activity_types: activityTypesSnake,
		activityTypes,
		date,
		after,
		until,
		direction,
		page_size: pageSizeSnake,
		pageSize,
		page_token: pageTokenSnake,
		pageToken,
	} = queryParams;
	const query = new URLSearchParams(
		cleanParams({
			activity_types: activityTypesSnake ?? activityTypes,
			date,
			after,
			until,
			direction,
			page_size: pageSizeSnake ?? pageSize,
			page_token: pageTokenSnake ?? pageToken,
		})
	);
	const queryString = query.toString();
	return backendRequest(
		`/api/alpaca/account/activities${queryString ? `?${queryString}` : ""}`,
		toRequestInit(requestOptions)
	);
}

export function getPortfolioHistory(params = {}, options) {
	const [queryParams, requestOptions] = splitParamsOptions(
		params,
		options
	);
	const {
		period,
		timeframe,
		date_start: dateStart,
		date_end: dateEnd,
		extended_hours: extendedHours,
	} = queryParams;
	const query = new URLSearchParams(
		cleanParams({
			period,
			timeframe,
			date_start: dateStart,
			date_end: dateEnd,
			extended_hours: extendedHours,
		})
	);
	const queryString = query.toString();
	return backendRequest(
		`/api/alpaca/account/portfolio/history${queryString ? `?${queryString}` : ""}`,
		toRequestInit(requestOptions)
	);
}

export function getLatestBar(symbol, options) {
	const normalized = String(symbol ?? "").trim().toUpperCase();
	return backendRequest(
		`/api/alpaca/bars/${encodeURIComponent(normalized)}`,
		toRequestInit(options)
	);
}
