import express from "express";
import cors from "cors";
import Alpaca from "@alpacahq/alpaca-trade-api";
import { getConfig } from "./config.js";
import { generateUserIdAndSaveUser } from "./userDetails.js";

const stripBuyers = (doc) => {
	const obj = typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
	const { buyers: _buyers, ...safe } = obj;
	return safe;
};

export function createApp({
	config = getConfig(),
	UserDetails = null,
	ModelDetails = null,
	fetchImpl = fetch,
} = {}) {
	const app = express();
	const corsOptions = config.corsOrigins.length
		? { origin: config.corsOrigins }
		: {};

	app.use(cors(corsOptions));
	app.use(express.json());

	const alpaca =
		config.alpacaKeyId && config.alpacaSecretKey
			? new Alpaca({
					keyId: config.alpacaKeyId,
					secretKey: config.alpacaSecretKey,
					paper: true,
					usePolygon: false,
			  })
			: null;

	const dbUnavailable = (res, name) =>
		res.status(503).json({
			success: false,
			message: `${name} database is not configured`,
		});

	app.get("/health", (req, res) => {
		res.status(200).json({
			status: "ok",
			uptime: Math.round(process.uptime()),
			databases: {
				customers: Boolean(UserDetails),
				models: Boolean(ModelDetails),
			},
		});
	});

	app.post("/api/createUser", async (req, res) => {
		if (!UserDetails) return dbUnavailable(res, "Customers");
		try {
			await generateUserIdAndSaveUser(UserDetails, req.body || {});
			res.status(201).json({ message: "User created successfully!" });
		} catch (error) {
			console.error("Error creating user:", error);
			res.status(500).json({ message: "Internal server error" });
		}
	});

	app.post("/api/authenticate", async (req, res) => {
		if (!UserDetails) return dbUnavailable(res, "Customers");
		try {
			const { email, apiKey, apiSecretKey } = req.body || {};
			const query = { "user.email": email };
			if (apiKey && apiSecretKey) {
				query["user.apiKey"] = apiKey;
				query["user.apiSecretKey"] = apiSecretKey;
			}

			const existingUser = await UserDetails.findOne(query);
			if (existingUser) {
				return res.json({
					success: true,
					message: "Authentication Successful",
				});
			}

			await generateUserIdAndSaveUser(UserDetails, req.body || {});
			return res
				.status(201)
				.json({ message: "User created successfully!" });
		} catch (error) {
			console.error("Error during authentication:", error);
			return res
				.status(500)
				.json({ success: false, message: "Internal Server Error" });
		}
	});

	app.get("/api/fetchModelDetails", async (req, res) => {
		if (!ModelDetails) return dbUnavailable(res, "Models");
		try {
			const docs = await ModelDetails.find();
			const modeldetails = docs.map(stripBuyers);
			res.status(200).json({ success: true, modeldetails });
		} catch (error) {
			console.error("Error fetching ModelDetails:", error);
			res
				.status(500)
				.json({ success: false, message: "Internal server error" });
		}
	});

	app.post("/api/models/add", async (req, res) => {
		if (!ModelDetails) return dbUnavailable(res, "Models");
		try {
			const { model_name, description, performance_metrics, price } =
				req.body || {};

			if (!model_name || !price) {
				return res.status(400).json({ error: "Missing required fields." });
			}

			const modelCount = await ModelDetails.countDocuments({});
			const newModel = new ModelDetails({
				model_id: modelCount + 1,
				model_name,
				description,
				performance_metrics,
				price,
			});
			await newModel.save();
			return res.status(201).json({ message: "Model added successfully." });
		} catch (error) {
			console.error("Error adding model:", error);
			return res.status(500).json({ error: "Internal Server Error" });
		}
	});

	app.post("/api/models/buyers/add/:model_id", async (req, res) => {
		if (!ModelDetails) return dbUnavailable(res, "Models");
		try {
			const { model_id } = req.params;
			const { apiKey, apiSecretKey } = req.body || {};
			if (!apiKey || !apiSecretKey) {
				return res.status(400).json({ error: "Missing required fields." });
			}
			if (!Number.isFinite(Number(model_id))) {
				return res.status(400).json({ error: "Invalid model id." });
			}

			const model = await ModelDetails.findOne({ model_id: Number(model_id) });
			if (!model) {
				return res.status(404).json({ error: "Model not found." });
			}

			model.buyers.push({ apiKey, apiSecretKey });
			await model.save();
			return res.status(200).json({ message: "Buyer added successfully." });
		} catch (error) {
			console.error("Error adding buyer:", error);
			return res.status(500).json({ error: "Internal Server Error" });
		}
	});

	app.post("/api/add-transaction/:userId", async (req, res) => {
		if (!UserDetails) return dbUnavailable(res, "Customers");
		try {
			const userId = parseInt(req.params.userId, 10);
			if (!Number.isInteger(userId)) {
				return res.status(400).json({ error: "Invalid user id" });
			}
			const user = await UserDetails.findOne({ "user.user_id": userId });
			if (!user) {
				return res.status(404).json({ error: "User not found" });
			}
			user.transactions.push(req.body || {});
			await user.save();
			return res.json({ message: "Transaction added successfully" });
		} catch (error) {
			console.error("Error adding transaction:", error);
			return res.status(500).json({ error: "Internal Server Error" });
		}
	});

	app.put("/api/updateKeys", async (req, res) => {
		if (!UserDetails) return dbUnavailable(res, "Customers");
		try {
			const { email, apiKey, apiSecretKey } = req.body || {};
			if (!email || !apiKey || !apiSecretKey) {
				return res.status(400).json({ message: "Missing required fields" });
			}
			const existingUser = await UserDetails.findOne({ "user.email": email });
			if (!existingUser || !existingUser.user?.[0]) {
				return res.status(404).json({ message: "User not found" });
			}
			existingUser.user[0].apiKey = apiKey;
			existingUser.user[0].apiSecretKey = apiSecretKey;
			await existingUser.save();
			return res.json({ message: "API Key and Secret Key updated successfully" });
		} catch (error) {
			console.error("Error updating keys:", error);
			return res.status(500).json({ message: "Internal server error" });
		}
	});

	app.get("/api/keys/:email", async (req, res) => {
		if (!UserDetails) return dbUnavailable(res, "Customers");
		try {
			const { email } = req.params;
			const user = await UserDetails.findOne({ "user.email": email });
			if (!user || !user.user?.[0]) {
				return res
					.status(404)
					.json({ success: false, message: "User not found" });
			}
			const { apiKey, apiSecretKey } = user.user[0];
			return res.json({ success: true, apiKey, apiSecretKey });
		} catch (error) {
			console.error("Error fetching user keys:", error);
			return res
				.status(500)
				.json({ success: false, message: "Internal server error" });
		}
	});

	app.get("/api/models/buyers/:model_id", async (req, res) => {
		if (!ModelDetails) return dbUnavailable(res, "Models");
		try {
			const model = await ModelDetails.findOne({
				model_id: Number(req.params.model_id),
			});
			if (!model) {
				return res.status(404).json({ message: "Model not found" });
			}
			// Only expose the public key id; never return buyer secrets.
			return res.json((model.buyers || []).map(({ apiKey }) => ({ apiKey })));
		} catch (error) {
			console.error(error);
			return res.status(500).json({ message: "Internal server error" });
		}
	});

	app.get("/fetchAlpacaData", async (req, res) => {
		if (!alpaca) {
			return res
				.status(503)
				.json({ error: "Alpaca credentials are not configured" });
		}
		try {
			const data = await alpaca.getAccount();
			return res.json(data);
		} catch (error) {
			console.error("Error fetching data from Alpaca API:", error.message);
			return res.status(500).json({ error: "Internal Server Error" });
		}
	});

	app.get("/news", async (req, res) => {
		if (!config.apcaKeyId || !config.apcaSecretKey) {
			return res
				.status(503)
				.json({ message: "Alpaca data credentials are not configured" });
		}
		const options = {
			method: "GET",
			headers: {
				"APCA-API-KEY-ID": config.apcaKeyId,
				"APCA-API-SECRET-KEY": config.apcaSecretKey,
			},
		};

		try {
			const response = await fetchImpl(
				"https://data.alpaca.markets/v1beta1/news",
				options
			);
			if (!response.ok) {
				return res
					.status(response.status)
					.json({ message: "Upstream news request failed" });
			}
			const data = await response.json();
			return res.json(data);
		} catch (err) {
			console.error(err);
			return res.status(500).json({ message: "Server error" });
		}
	});

	app.use((req, res) => {
		res.status(404).json({ error: "Not Found" });
	});

	// eslint-disable-next-line no-unused-vars
	app.use((err, req, res, next) => {
		console.error("Unhandled error:", err);
		res.status(500).json({ error: "Internal Server Error" });
	});

	return app;
}
