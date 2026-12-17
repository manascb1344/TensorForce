import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../app.js";
import { generateUserIdAndSaveUser, getNextUserId } from "../userDetails.js";
import { decryptSecret } from "../crypto.js";

const TEST_ENCRYPTION_KEY = "c3d4e5f6".repeat(8);

const baseConfig = {
	apiKeyEncryptionKey: TEST_ENCRYPTION_KEY,
	corsOrigins: [],
	alpacaKeyId: "",
	alpacaSecretKey: "",
	apcaKeyId: "",
	apcaSecretKey: "",
	logLevel: "error",
	logBodies: false,
	metricsEnabled: true,
	cacheTtlMs: 30000,
	cacheMaxEntries: 200,
	newsCacheTtlMs: 60000,
	bodyLimit: "100kb",
};

const makeMaxIdModel = (maxId, saveBehavior = async () => {}) => {
	const calls = {
		findOne: [],
		sort: [],
		lean: 0,
		saves: [],
	};
	function ModelDetails(doc) {
		calls.saves.push(doc);
		this.doc = doc;
		this.save = () => saveBehavior(doc, calls.saves.length);
	}
	ModelDetails.findOne = (...args) => {
		calls.findOne.push(args);
		return {
			sort(spec) {
				calls.sort.push(spec);
				return this;
			},
			lean: async () => {
				calls.lean += 1;
				return maxId === null ? null : { model_id: maxId };
			},
		};
	};
	ModelDetails.find = async () => [];
	return { ModelDetails, calls };
};

test("routes pass projections to Mongo queries", async () => {
	let findArgs;
	const ModelDetails = {
		find: async (...args) => {
			findArgs = args;
			return [];
		},
	};
	const appModels = createApp({ config: baseConfig, ModelDetails });
	await request(appModels).get("/api/fetchModelDetails");
	assert.deepEqual(findArgs, [{}, { buyers: 0 }]);

	let keysArgs;
	const UserDetailsKeys = {
		findOne: async (...args) => {
			keysArgs = args;
			return { user: [{ apiKey: "k", apiSecretKey: "s" }] };
		},
	};
	const appKeys = createApp({ config: baseConfig, UserDetails: UserDetailsKeys });
	const keysRes = await request(appKeys).get("/api/keys/a@b.com");
	assert.equal(keysRes.status, 200);
	assert.deepEqual(keysArgs, [
		{ "user.email": "a@b.com" },
		{
			"user.user_id": 1,
			"user.apiKey": 1,
			"user.apiSecretKey": 1,
		},
	]);

	let buyersArgs;
	const ModelDetailsBuyers = {
		findOne: async (...args) => {
			buyersArgs = args;
			return { buyers: [{ apiKey: "k", apiSecretKey: "s" }] };
		},
	};
	const appBuyers = createApp({
		config: baseConfig,
		ModelDetails: ModelDetailsBuyers,
	});
	const buyersRes = await request(appBuyers).get("/api/models/buyers/2");
	assert.equal(buyersRes.status, 200);
	assert.deepEqual(buyersArgs, [
		{ model_id: 2 },
		{ "buyers.apiKey": 1 },
	]);
	assert.deepEqual(buyersRes.body, [{ apiKey: "k" }]);

	let authArgs;
	const UserDetailsAuth = {
		findOne: async (...args) => {
			authArgs = args;
			return { _id: "user-id" };
		},
	};
	const appAuth = createApp({ config: baseConfig, UserDetails: UserDetailsAuth });
	const authRes = await request(appAuth)
		.post("/api/authenticate")
		.send({ email: "auth@example.com" });
	assert.equal(authRes.status, 200);
	assert.deepEqual(authRes.body, {
		success: true,
		message: "Authentication Successful",
	});
	assert.deepEqual(authArgs, [
		{ "user.email": "auth@example.com" },
		{ _id: 1 },
	]);
});

test("POST /api/models/add allocates max model id and retries duplicate key", async () => {
	const first = makeMaxIdModel(7);
	const app = createApp({ config: baseConfig, ModelDetails: first.ModelDetails });
	const res = await request(app)
		.post("/api/models/add")
		.send({ model_name: "model", price: 10 });
	assert.equal(res.status, 201);
	assert.deepEqual(res.body, { message: "Model added successfully." });
	assert.deepEqual(first.calls.findOne[0], [{}, { model_id: 1 }]);
	assert.deepEqual(first.calls.sort[0], { model_id: -1 });
	assert.equal(first.calls.lean, 1);
	assert.equal(first.calls.saves.length, 1);
	assert.equal(first.calls.saves[0].model_id, 8);

	const retry = makeMaxIdModel(7, async (_doc, callNumber) => {
		if (callNumber === 1) {
			const error = new Error("duplicate");
			error.code = 11000;
			throw error;
		}
	});
	const appRetry = createApp({ config: baseConfig, ModelDetails: retry.ModelDetails });
	const retryRes = await request(appRetry)
		.post("/api/models/add")
		.send({ model_name: "model", price: 10 });
	assert.equal(retryRes.status, 201);
	assert.equal(retry.calls.saves.length, 2);
	assert.deepEqual(
		retry.calls.saves.map((doc) => doc.model_id),
		[8, 9]
	);
});

test("POST /api/models/add returns 500 after duplicate-key retries are exhausted", async () => {
	const exhausted = makeMaxIdModel(7, async () => {
		const error = new Error("duplicate key value");
		error.code = 11000;
		error.apiKey = "sentinel-model-key";
		throw error;
	});
	const app = createApp({
		config: baseConfig,
		ModelDetails: exhausted.ModelDetails,
	});
	const res = await request(app)
		.post("/api/models/add")
		.send({ model_name: "model", price: 10 });
	assert.equal(res.status, 500);
	assert.deepEqual(res.body, { error: "Internal Server Error" });
	assert.equal(exhausted.calls.saves.length, 4);
	assert.equal(JSON.stringify(res.body).includes("11000"), false);
	assert.equal(JSON.stringify(res.body).includes("duplicate"), false);
});

test("POST /api/models/add does not retry non-duplicate errors", async () => {
	const failing = makeMaxIdModel(7, async () => {
		const error = new Error("other failure");
		error.code = "E_OTHER";
		throw error;
	});
	const app = createApp({ config: baseConfig, ModelDetails: failing.ModelDetails });
	const res = await request(app)
		.post("/api/models/add")
		.send({ model_name: "model", price: 10 });
	assert.equal(res.status, 500);
	assert.deepEqual(res.body, { error: "Internal Server Error" });
	assert.equal(failing.calls.saves.length, 1);
});

test("POST /api/models/add handles an empty collection", async () => {
	const empty = makeMaxIdModel(null);
	const app = createApp({ config: baseConfig, ModelDetails: empty.ModelDetails });
	const res = await request(app)
		.post("/api/models/add")
		.send({ model_name: "first", price: 1 });
	assert.equal(res.status, 201);
	assert.equal(empty.calls.saves[0].model_id, 1);
});

test("POST /api/models/buyers/add/:model_id uses findOneAndUpdate with $push", async () => {
	let updateArgs;
	let updateResult = null;
	const ModelDetails = {
		findOneAndUpdate: async (...args) => {
			updateArgs = args;
			return updateResult;
		},
	};
	const app = createApp({ config: baseConfig, ModelDetails });

	const missing = await request(app)
		.post("/api/models/buyers/add/3")
		.send({ apiKey: "key-1", apiSecretKey: "secret-1" });
	assert.equal(missing.status, 404);
	assert.deepEqual(missing.body, { error: "Model not found." });
	assert.equal(updateArgs[0].model_id, 3);
	assert.deepEqual(updateArgs[2], { new: true });
	const pushedBuyer = updateArgs[1].$push.buyers;
	assert.match(pushedBuyer.apiKey, /^tfk:v1:v1:/);
	assert.match(pushedBuyer.apiKeyFingerprint, /^[0-9a-f]{64}$/);
	assert.equal(pushedBuyer.apiSecretKey, undefined);
	assert.equal(
		decryptSecret(pushedBuyer.apiKey, {
			key: TEST_ENCRYPTION_KEY,
			aad: "buyer:3:apiKey",
		}),
		"key-1"
	);

	updateResult = { _id: "model-id" };
	const success = await request(app)
		.post("/api/models/buyers/add/3")
		.send({ apiKey: "key-1", apiSecretKey: "secret-1" });
	assert.equal(success.status, 200);
	assert.deepEqual(success.body, { message: "Buyer added successfully." });

	const invalid = await request(app)
		.post("/api/models/buyers/add/not-a-number")
		.send({ apiKey: "key-1", apiSecretKey: "secret-1" });
	assert.equal(invalid.status, 400);
	assert.deepEqual(invalid.body, { error: "Invalid model id." });
});

test("POST /api/add-transaction/:userId uses updateOne with $push and validators", async () => {
	const calls = [];
	let updateResult = { matchedCount: 1 };
	const UserDetails = {
		updateOne: async (...args) => {
			calls.push(args);
			return updateResult;
		},
	};
	const app = createApp({ config: baseConfig, UserDetails });
	const transaction = { model_id: 1, amount: 10, transaction_type: "buy" };
	const success = await request(app)
		.post("/api/add-transaction/5")
		.send(transaction);
	assert.equal(success.status, 200);
	assert.deepEqual(success.body, { message: "Transaction added successfully" });
	assert.deepEqual(calls[0], [
		{ "user.user_id": 5 },
		{ $push: { transactions: transaction } },
		{ runValidators: true },
	]);

	updateResult = { matchedCount: 0 };
	const missing = await request(app)
		.post("/api/add-transaction/5")
		.send(transaction);
	assert.equal(missing.status, 404);
	assert.deepEqual(missing.body, { error: "User not found" });

	const invalid = await request(app)
		.post("/api/add-transaction/not-an-id")
		.send(transaction);
	assert.equal(invalid.status, 400);
	assert.deepEqual(invalid.body, { error: "Invalid user id" });
});

test("PUT /api/updateKeys uses updateOne with positional $set", async () => {
	const calls = [];
	let updateResult = { matchedCount: 1 };
	const findOneCalls = [];
	const UserDetails = {
		findOne: async (...args) => {
			findOneCalls.push(args);
			return {
				_id: "user-id",
				user: [{ user_id: 7, email: "user@example.com" }],
			};
		},
		updateOne: async (...args) => {
			calls.push(args);
			return updateResult;
		},
	};
	const app = createApp({ config: baseConfig, UserDetails });
	const success = await request(app).put("/api/updateKeys").send({
		email: "user@example.com",
		apiKey: "new-key",
		apiSecretKey: "new-secret",
	});
	assert.equal(success.status, 200);
	assert.deepEqual(success.body, {
		message: "API Key and Secret Key updated successfully",
	});
	assert.deepEqual(findOneCalls[0], [
		{ "user.email": "user@example.com" },
		{ "user.user_id": 1, "user.email": 1 },
	]);
	assert.deepEqual(calls[0][0], { "user.email": "user@example.com" });
	assert.deepEqual(calls[0][2], { runValidators: true });
	const setFields = calls[0][1].$set;
	assert.match(setFields["user.$.apiKey"], /^tfk:v1:v1:/);
	assert.match(setFields["user.$.apiSecretKey"], /^tfk:v1:v1:/);
	assert.match(setFields["user.$.apiKeyFingerprint"], /^[0-9a-f]{64}$/);
	assert.equal(
		decryptSecret(setFields["user.$.apiKey"], {
			key: TEST_ENCRYPTION_KEY,
			aad: "user:7:apiKey",
		}),
		"new-key"
	);
	assert.equal(
		decryptSecret(setFields["user.$.apiSecretKey"], {
			key: TEST_ENCRYPTION_KEY,
			aad: "user:7:apiSecretKey",
		}),
		"new-secret"
	);

	updateResult = { matchedCount: 0 };
	const missing = await request(app).put("/api/updateKeys").send({
		email: "missing@example.com",
		apiKey: "new-key",
		apiSecretKey: "new-secret",
	});
	assert.equal(missing.status, 404);
	assert.deepEqual(missing.body, { message: "User not found" });
});

test("getNextUserId queries only user_id sorted and limited with lean", async () => {
	const captures = {};
	let rows = [{ user: [{ user_id: 41 }] }];
	const UserDetails = {
		find(...args) {
			captures.find = args;
			return {
				sort(spec) {
					captures.sort = spec;
					return this;
				},
				limit(limit) {
					captures.limit = limit;
					return this;
				},
				lean: async () => {
					captures.lean = true;
					return rows;
				},
			};
		},
	};
	assert.equal(await getNextUserId(UserDetails), 42);
	assert.deepEqual(captures.find, [{}, { "user.user_id": 1 }]);
	assert.deepEqual(captures.sort, { "user.user_id": -1 });
	assert.equal(captures.limit, 1);
	assert.equal(captures.lean, true);

	rows = [];
	assert.equal(await getNextUserId(UserDetails), 1);
});

test("generateUserIdAndSaveUser retries duplicate key and bounds retries", async () => {
	const makeUserModel = (createBehavior) => {
		let createCalls = 0;
		return {
			find() {
				return {
					sort() {
						return this;
					},
					limit() {
						return this;
					},
					lean: async () => [{ user: [{ user_id: 10 }] }],
				};
			},
			create: async (doc) => {
				createCalls += 1;
				return createBehavior(doc, createCalls);
			},
			get createCalls() {
				return createCalls;
			},
		};
	};

	const retryModel = makeUserModel(async (doc, callNumber) => {
		if (callNumber === 1) {
			const error = new Error("duplicate");
			error.code = 11000;
			throw error;
		}
		return { user: [doc.user] };
	});
	const created = await generateUserIdAndSaveUser(retryModel, {
		email: "new@example.com",
	});
	assert.equal(retryModel.createCalls, 2);
	assert.equal(created.user[0].user_id, 11);
	assert.equal(created.user[0].username, "user11");
	assert.equal(created.user[0].balance, 0);

	const exhaustedModel = makeUserModel(async () => {
		const error = new Error("duplicate");
		error.code = 11000;
		throw error;
	});
	await assert.rejects(() =>
		generateUserIdAndSaveUser(exhaustedModel, { email: "dup@example.com" })
	);
	assert.equal(exhaustedModel.createCalls, 4);

	const otherModel = makeUserModel(async () => {
		throw new Error("validation failed");
	});
	await assert.rejects(() =>
		generateUserIdAndSaveUser(otherModel, { email: "bad@example.com" })
	);
	assert.equal(otherModel.createCalls, 1);
});
