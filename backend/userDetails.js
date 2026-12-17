import mongoose from "mongoose";

export const userDetailsSchema = new mongoose.Schema({
	user: [
		{
			user_id: { type: Number, unique: true },
			username: { type: String },
			email: { type: String, unique: true },
			auth0Sub: { type: String, unique: true, sparse: true },
			balance: { type: Number },
			apiKey: { type: String },
			apiSecretKey: { type: String },
			apiKeyFingerprint: { type: String },
		},
	],
	transactions: [
		{
			model_id: { type: Number },
			transaction_date: { type: Date },
			amount: { type: Number },
			transaction_type: { type: String, enum: ["buy", "sell"] },
		},
	],
	portfolios: [
		{
			model_id: { type: Number },
			quantity: { type: Number },
			average_price: { type: Number },
			current_value: { type: Number },
		},
	],
});

export const createUserDetailsModel = (uri, options = {}) => {
	const connection = mongoose.createConnection(uri, {
		serverSelectionTimeoutMS: options.serverSelectionTimeoutMs ?? 10000,
		...(options.maxPoolSize !== undefined
			? { maxPoolSize: options.maxPoolSize }
			: {}),
	});

	connection.on("connected", () => {
		console.log("Customers Database Connected");
	});

	connection.on("error", (error) => {
		console.error("Error connecting to Customers Database:", error);
	});

	return {
		connection,
		model: connection.model("UserDetails", userDetailsSchema),
	};
};

export const getNextUserId = async (UserDetails) => {
	const result = await UserDetails.find({}, { "user.user_id": 1 })
		.sort({ "user.user_id": -1 })
		.limit(1)
		.lean();

	if (
		result &&
		result.length > 0 &&
		result[0].user &&
		result[0].user.length > 0
	) {
		return result[0].user[0].user_id + 1;
	}
	return 1;
};

export const generateUserIdAndSaveUser = async (
	UserDetails,
	userData = {},
	options = {}
) => {
	let attempts = 0;
	for (;;) {
		const user_id = await getNextUserId(UserDetails);
		// Only accept known profile fields; never let the request override user_id or balance.
		const newUser = {
			user_id,
			balance: 0,
			username: userData.username,
			email: userData.email,
			auth0Sub: userData.auth0Sub,
			apiKey: userData.apiKey,
			apiSecretKey: userData.apiSecretKey,
			apiKeyFingerprint: userData.apiKeyFingerprint,
		};

		if (!newUser.username) {
			newUser.username = `user${user_id}`;
		}
		if (typeof options.prepareUser === "function") {
			Object.assign(newUser, options.prepareUser(user_id, newUser) || {});
		}

		try {
			const createdUser = await UserDetails.create({ user: newUser });
			console.log("User created:", createdUser?.user?.[0]?.user_id ?? user_id);
			return createdUser;
		} catch (error) {
			if (error?.code === 11000 && attempts < 3) {
				attempts += 1;
				continue;
			}
			throw error;
		}
	}
};
