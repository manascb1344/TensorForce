import React from "react";
import { Auth0Provider } from "@auth0/auth0-react";
import { BrowserRouter } from "react-router-dom";
import { createRoot } from "react-dom/client";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import AppRoutes from "./AppRoutes";
import ContextProvider from "./MainDashboard/contexts/ContextProvider";
import ErrorBoundary from "./components/ErrorBoundary";
import AuthTokenBridge from "./components/AuthTokenBridge";
import {
	auth0ClientId,
	auth0Domain,
	buildAuth0AuthorizationParams,
} from "./config";
import "./index.css";

const AppWrapper = () => (
	<ErrorBoundary>
		<Auth0Provider
			domain={auth0Domain}
			clientId={auth0ClientId}
			cacheLocation="localstorage"
			useRefreshTokens
			authorizationParams={buildAuth0AuthorizationParams(
				window.location.origin
			)}
			onRedirectCallback={(appState) => {
				const target = appState?.returnTo || "/dashboardv2";
				window.history.replaceState({}, document.title, target);
				window.dispatchEvent(new PopStateEvent("popstate"));
			}}
		>
			<AuthTokenBridge />
			<BrowserRouter>
				<ContextProvider>
					<AppRoutes />
					<Analytics />
					<SpeedInsights />
				</ContextProvider>
			</BrowserRouter>
			<ToastContainer
				position="bottom-right"
				newestOnTop
				theme="colored"
			/>
		</Auth0Provider>
	</ErrorBoundary>
);

const root = createRoot(document.getElementById("root"));
root.render(<AppWrapper />);
