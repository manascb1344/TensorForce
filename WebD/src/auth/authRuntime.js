import { Auth0Client } from "@auth0/auth0-spa-js";
import {
	auth0ClientId,
	auth0Domain,
	buildAuth0AuthorizationParams,
} from "../config.js";

const CODE_RE = /[?&]code=/;
const STATE_RE = /[?&]state=/;
const ERROR_RE = /[?&]error=/;

function hasAuthParams(search = window.location.search) {
	return (CODE_RE.test(search) || ERROR_RE.test(search)) && STATE_RE.test(search);
}

export function createAuthClient() {
	return new Auth0Client({
		domain: auth0Domain,
		clientId: auth0ClientId,
		cacheLocation: "localstorage",
		useRefreshTokens: true,
		authorizationParams: buildAuth0AuthorizationParams(window.location.origin),
	});
}

export async function initAuthRuntime({ onRedirectCallback } = {}) {
	const client = createAuthClient();

	let user;
	if (hasAuthParams()) {
		const { appState = {}, response_type } = await client.handleRedirectCallback();
		user = await client.getUser();
		onRedirectCallback?.({ ...appState, response_type }, user);
	} else {
		await client.checkSession();
		user = await client.getUser();
	}

	return { client, user };
}
