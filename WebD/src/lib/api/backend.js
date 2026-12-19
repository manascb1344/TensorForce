import { backendRequest } from "./client.js";
import { jsonRequestInit, toRequestInit } from "./requestOptions.js";

export function authenticate(userData, options) {
	return backendRequest(
		"/api/authenticate",
		jsonRequestInit("POST", userData, options)
	);
}

export function getDashboard(payload = {}, options) {
	return backendRequest(
		"/api/dashboard",
		jsonRequestInit("POST", payload, options)
	);
}

export function getNews(options) {
	return backendRequest("/news", toRequestInit(options));
}

export function fetchModels(options) {
	return backendRequest("/api/fetchModelDetails", toRequestInit(options));
}

export function addModel(payload, options) {
	return backendRequest(
		"/api/models/add",
		jsonRequestInit("POST", payload, options)
	);
}

export function getKeys(email, options) {
	return backendRequest(
		`/api/keys/${encodeURIComponent(String(email ?? ""))}`,
		toRequestInit(options)
	);
}

export function updateKeys(payload, options) {
	return backendRequest(
		"/api/updateKeys",
		jsonRequestInit("PUT", payload, options)
	);
}

export function getBuyers(modelId, options) {
	return backendRequest(
		`/api/models/buyers/${encodeURIComponent(String(modelId ?? ""))}`,
		toRequestInit(options)
	);
}

export function addBuyer(modelId, payload = {}, options) {
	return backendRequest(
		`/api/models/buyers/add/${encodeURIComponent(String(modelId ?? ""))}`,
		jsonRequestInit("POST", payload, options)
	);
}
