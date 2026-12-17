import React from "react";
import { Auth0Provider } from "@auth0/auth0-react";
import { BrowserRouter as Router } from "react-router-dom";
import { createRoot } from "react-dom/client";
import AppRoutes from "./AppRoutes";
import "./index.css";
import ContextProvider from "./MainDashboard/contexts/ContextProvider";
import { Analytics } from "@vercel/analytics/react";
import { AUTH0_DOMAIN, AUTH0_CLIENT_ID } from "./config";
import { SpeedInsights } from "@vercel/speed-insights/react";

const AppWrapper = () => {

	return (
		<Auth0Provider
			domain={AUTH0_DOMAIN}
			clientId={AUTH0_CLIENT_ID}
			authorizationParams={{
				redirect_uri: window.location.origin,
			}}
		>
			<ContextProvider>
				<Router>
					<AppRoutes />
					<Analytics />
					<SpeedInsights />
				</Router>
			</ContextProvider>
		</Auth0Provider>
	);
};

const root = createRoot(document.getElementById("root"));
root.render(<AppWrapper />);
