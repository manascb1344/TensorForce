import { useLayoutEffect } from "react";
import { useAuth0 } from "../auth/AuthProvider";
import { auth0Audience } from "../config.js";
import {
	resetAuthTokenHandlers,
	setAuthTokenHandlers,
} from "../lib/authToken.js";

export const AuthTokenBridge = () => {
	const { isAuthenticated, getAccessTokenSilently, loginWithRedirect } =
		useAuth0();

	useLayoutEffect(() => {
		if (!isAuthenticated || !auth0Audience) {
			resetAuthTokenHandlers();
			return undefined;
		}

		setAuthTokenHandlers({
			getAccessTokenSilently,
			loginWithRedirect: () =>
				loginWithRedirect({
					appState: {
						returnTo: `${window.location.pathname}${window.location.search}`,
					},
				}),
		});

		return () => {
			resetAuthTokenHandlers();
		};
	}, [getAccessTokenSilently, isAuthenticated, loginWithRedirect]);

	return null;
};

export default AuthTokenBridge;
