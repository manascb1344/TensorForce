import mongoose from "mongoose";

export const modelDetailsSchema = new mongoose.Schema({
	model_id: { type: Number, unique: true },
	model_name: { type: String },
	description: { type: String },
	performance_metrics: [
		{
			metric_name: { type: String },
			value: { type: Number },
		},
	],
	price: { type: Number },
	buyers: [
		{
			apiKey: { type: String },
			apiSecretKey: { type: String },
		},
	],
});

export const createModelDetailsModel = (uri) => {
	const connection = mongoose.createConnection(uri, {
		serverSelectionTimeoutMS: 10000,
	});

	connection.on("connected", () => {
		console.log("Models Database Connected");
	});

	connection.on("error", (error) => {
		console.error("Error connecting to Models Database:", error);
	});

	return {
		connection,
		model: connection.model("modeldetail", modelDetailsSchema),
	};
};
