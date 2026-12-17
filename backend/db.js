import { createUserDetailsModel } from "./userDetails.js";
import { createModelDetailsModel } from "./modelDetails.js";

export function connectDatabases({ mongoUri, modelsUri }) {
	const customers = mongoUri ? createUserDetailsModel(mongoUri) : null;
	const models = modelsUri ? createModelDetailsModel(modelsUri) : null;

	if (!customers) {
		console.warn("MONGODB_URI is not set; customer database features are disabled.");
	}
	if (!models) {
		console.warn("MONGODB_MODELS_URI is not set; model database features are disabled.");
	}

	return {
		UserDetails: customers?.model ?? null,
		ModelDetails: models?.model ?? null,
		close: async () => {
			await Promise.all([
				customers?.connection.close(),
				models?.connection.close(),
			]);
		},
	};
}
