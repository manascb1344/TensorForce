import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { migrateKeys } from "../migration.js";
import {
	encryptSecret,
	decryptSecret,
	parseEncryptionKey,
	secretFingerprint,
} from "../crypto.js";
import { TEST_ENCRYPTION_KEY } from "../test-support/auth-fixture.js";
import { createCaptureLogger } from "../test-support/auth-fixture.js";

const execFileAsync = promisify(execFile);
const backendDir = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	".."
);
const key = parseEncryptionKey(TEST_ENCRYPTION_KEY);

const clone = (value) => JSON.parse(JSON.stringify(value));

const createMigrationFakes = ({ users = [], models = [] } = {}) => {
	const state = {
		users: clone(users),
		models: clone(models),
		userUpdates: [],
		modelUpdates: [],
	};
	const UserDetails = {
		find: async () => clone(state.users),
		updateOne: async (filter, update) => {
			state.userUpdates.push({ filter, update });
			const doc = state.users.find((candidate) =>
				filter._id !== undefined
					? candidate._id === filter._id
					: (candidate.user || []).some(
							(entry) =>
								Number(entry.user_id) === Number(filter["user.user_id"])
					  )
			);
			if (!doc) return { matchedCount: 0 };
			for (const [fieldPath, value] of Object.entries(update.$set || {})) {
				if (fieldPath.startsWith("user.$.")) {
					const field = fieldPath.slice("user.$.".length);
					const index = doc.user.findIndex(
						(entry) =>
							Number(entry.user_id) === Number(filter["user.user_id"])
					);
					doc.user[index >= 0 ? index : 0][field] = value;
				} else if (fieldPath.startsWith("user.")) {
					const [, index, field] = fieldPath.split(".");
					doc.user[Number(index)][field] = value;
				} else {
					doc[fieldPath] = value;
				}
			}
			return { matchedCount: 1 };
		},
	};
	const ModelDetails = {
		find: async () => clone(state.models),
		updateOne: async (filter, update) => {
			state.modelUpdates.push({ filter, update });
			const doc = state.models.find(
				(candidate) => candidate._id === filter._id
			);
			if (!doc) return { matchedCount: 0 };
			Object.assign(doc, update.$set || {});
			return { matchedCount: 1 };
		},
	};
	return { UserDetails, ModelDetails, state };
};

const makeFixtures = () => ({
	users: [
		{
			_id: "u1",
			user: [
				{
					user_id: 1,
					email: "one@example.com",
					apiKey: "plain-key-1",
					apiSecretKey: "plain-secret-1",
				},
			],
		},
		{
			_id: "u2",
			user: [
				{
					user_id: 2,
					email: "two@example.com",
					apiKey: encryptSecret("encrypted-key-2", {
						key,
						keyId: "v1",
						aad: "user:2:apiKey",
					}),
					apiSecretKey: encryptSecret("encrypted-secret-2", {
						key,
						keyId: "v1",
						aad: "user:2:apiSecretKey",
					}),
				},
			],
		},
		{
			_id: "u3",
			user: [
				{
					user_id: 3,
					email: "three@example.com",
					apiKey: encryptSecret("encrypted-key-3", {
						key,
						keyId: "v1",
						aad: "user:3:apiKey",
					}),
					apiSecretKey: encryptSecret("encrypted-secret-3", {
						key,
						keyId: "v1",
						aad: "user:3:apiSecretKey",
					}),
					apiKeyFingerprint: secretFingerprint("encrypted-key-3", key),
				},
			],
		},
	],
	models: [
		{
			_id: "m1",
			model_id: 1,
			buyers: [
				{
					email: "buyer@example.com",
					apiKey: "buyer-plain-key",
					apiSecretKey: "buyer-plain-secret",
				},
				{
					email: "migrated@example.com",
					apiKeyFingerprint: secretFingerprint("migrated-key", key),
					purchasedAt: "2026-01-01T00:00:00.000Z",
				},
			],
		},
	],
});

test("migrateKeys dry-run reports changes and performs no writes", async () => {
	const { UserDetails, ModelDetails, state } = createMigrationFakes(
		makeFixtures()
	);
	const { logger, raw } = createCaptureLogger();
	const summary = await migrateKeys({
		UserDetails,
		ModelDetails,
		key,
		keyId: "v1",
		apply: false,
		logger,
	});
	assert.equal(summary.apply, false);
	assert.equal(summary.userEntriesChanged, 2);
	assert.equal(summary.userKeysEncrypted, 2);
	assert.equal(summary.fingerprintsBackfilled, 2);
	assert.equal(summary.modelDocumentsChanged, 1);
	assert.equal(summary.buyersConverted, 1);
	assert.equal(state.userUpdates.length, 0);
	assert.equal(state.modelUpdates.length, 0);
	assert.equal(raw().includes("plain-key-1"), false);
	assert.equal(raw().includes("plain-secret-1"), false);
	assert.equal(raw().includes("buyer-plain-secret"), false);
});

test("migrateKeys apply encrypts user keys, backfills fingerprints and strips buyer secrets", async () => {
	const { UserDetails, ModelDetails, state } = createMigrationFakes(
		makeFixtures()
	);
	const { logger, raw } = createCaptureLogger();
	const summary = await migrateKeys({
		UserDetails,
		ModelDetails,
		key,
		keyId: "v1",
		apply: true,
		logger,
	});
	assert.equal(summary.apply, true);
	assert.equal(summary.userEntriesChanged, 2);
	assert.equal(state.userUpdates.length, 2);
	assert.equal(state.modelUpdates.length, 1);

	const user1 = state.users[0].user[0];
	assert.match(user1.apiKey, /^tfk:v1:v1:/);
	assert.match(user1.apiSecretKey, /^tfk:v1:v1:/);
	assert.equal(
		decryptSecret(user1.apiKey, { key, aad: "user:1:apiKey" }),
		"plain-key-1"
	);
	assert.equal(
		decryptSecret(user1.apiSecretKey, { key, aad: "user:1:apiSecretKey" }),
		"plain-secret-1"
	);
	assert.equal(
		user1.apiKeyFingerprint,
		secretFingerprint("plain-key-1", key)
	);

	const user2 = state.users[1].user[0];
	assert.equal(
		user2.apiKeyFingerprint,
		secretFingerprint("encrypted-key-2", key)
	);
	assert.equal(
		state.userUpdates.some(
			(update) => update.filter["user.user_id"] === 3
		),
		false
	);

	const model = state.models[0];
	assert.equal(model.buyers.length, 2);
	assert.deepEqual(Object.keys(model.buyers[0]).sort(), [
		"apiKeyFingerprint",
		"email",
		"purchasedAt",
	]);
	assert.equal(model.buyers[0].email, "buyer@example.com");
	assert.equal(
		model.buyers[0].apiKeyFingerprint,
		secretFingerprint("buyer-plain-key", key)
	);
	assert.ok(model.buyers[0].purchasedAt instanceof Date);
	assert.equal(model.buyers[0].apiKey, undefined);
	assert.equal(model.buyers[0].apiSecretKey, undefined);
	assert.equal(
		model.buyers[1].apiKeyFingerprint,
		secretFingerprint("migrated-key", key)
	);

	assert.equal(JSON.stringify(state).includes("plain-key-1"), false);
	assert.equal(JSON.stringify(state).includes("plain-secret-1"), false);
	assert.equal(JSON.stringify(state).includes("buyer-plain-secret"), false);
	assert.equal(raw().includes("plain-key-1"), false);
	assert.equal(raw().includes("plain-secret-1"), false);
});

test("migrateKeys apply is idempotent on a second run", async () => {
	const { UserDetails, ModelDetails, state } = createMigrationFakes(
		makeFixtures()
	);
	await migrateKeys({ UserDetails, ModelDetails, key, apply: true });
	const afterFirst = {
		userUpdates: state.userUpdates.length,
		modelUpdates: state.modelUpdates.length,
	};
	const summary = await migrateKeys({
		UserDetails,
		ModelDetails,
		key,
		apply: true,
	});
	assert.equal(summary.userEntriesChanged, 0);
	assert.equal(summary.userKeysEncrypted, 0);
	assert.equal(summary.fingerprintsBackfilled, 0);
	assert.equal(summary.modelDocumentsChanged, 0);
	assert.equal(summary.buyersConverted, 0);
	assert.equal(state.userUpdates.length, afterFirst.userUpdates);
	assert.equal(state.modelUpdates.length, afterFirst.modelUpdates);
});

test("migrateKeys links buyers to matching users and remains idempotent", async () => {
	const fixtures = makeFixtures();
	fixtures.models[0].buyers.push(
		{ email: "ONE@example.com", apiKey: "linked-by-email-key" },
		{
			apiKeyFingerprint: secretFingerprint(
				"encrypted-key-3",
				key
			),
		}
	);
	const { UserDetails, ModelDetails, state } = createMigrationFakes(fixtures);
	const summary = await migrateKeys({
		UserDetails,
		ModelDetails,
		key,
		apply: true,
	});
	assert.equal(summary.buyersLinked, 2);
	const emailBuyer = state.models[0].buyers.find(
		(buyer) => buyer.email === "ONE@example.com"
	);
	assert.equal(emailBuyer.userId, 1);
	const fingerprintBuyer = state.models[0].buyers.find(
		(buyer) =>
			buyer.apiKeyFingerprint ===
			secretFingerprint("encrypted-key-3", key)
	);
	assert.equal(fingerprintBuyer.userId, 3);

	const second = await migrateKeys({
		UserDetails,
		ModelDetails,
		key,
		apply: true,
	});
	assert.equal(second.buyersLinked, 0);
	assert.equal(second.modelDocumentsChanged, 0);
});

test("migrateKeys dedupes converted buyers by fingerprint and email", async () => {
	const { UserDetails, ModelDetails, state } = createMigrationFakes({
		users: [],
		models: [
			{
				_id: "m-dup",
				model_id: 5,
				buyers: [
					{ email: "dup@example.com", apiKey: "same-key" },
					{ email: "dup@example.com", apiKey: "same-key" },
					{
						email: "dup@example.com",
						apiKeyFingerprint: secretFingerprint("same-key", key),
						purchasedAt: "2026-01-01T00:00:00.000Z",
					},
				],
			},
		],
	});
	const summary = await migrateKeys({
		UserDetails,
		ModelDetails,
		key,
		apply: true,
	});
	assert.equal(summary.buyersDeduped, 2);
	assert.equal(state.models[0].buyers.length, 1);
	assert.equal(state.models[0].buyers[0].email, "dup@example.com");
});

test("migrateKeys fails closed on missing or invalid keys and wrong-key ciphertext", async () => {
	const { UserDetails, ModelDetails } = createMigrationFakes({
		users: [],
		models: [],
	});
	await assert.rejects(
		() => migrateKeys({ UserDetails, ModelDetails, key: "", apply: false }),
		/Invalid encryption key/
	);
	await assert.rejects(
		() => migrateKeys({ UserDetails, ModelDetails, key: "short", apply: false }),
		/Invalid encryption key/
	);
	const wrongKey = parseEncryptionKey("f".repeat(64));
	const { UserDetails: WrongUserDetails } = createMigrationFakes({
		users: [
			{
				_id: "u-wrong",
				user: [
					{
						user_id: 1,
						apiKey: encryptSecret("secret", {
							key,
							aad: "user:1:apiKey",
						}),
					},
				],
			},
		],
	});
	await assert.rejects(
		() =>
			migrateKeys({
				UserDetails: WrongUserDetails,
				ModelDetails: null,
				key: wrongKey,
				apply: false,
			}),
		/Unable to decrypt secret/
	);
});

test("migrate-keys CLI help, flag conflicts and missing/invalid key handling", async () => {
	const script = path.join(backendDir, "scripts", "migrate-keys.js");

	const help = await execFileAsync(process.execPath, [script, "--help"], {
		cwd: backendDir,
	});
	assert.match(help.stdout, /Usage: node scripts\/migrate-keys\.js/);

	await assert.rejects(
		() =>
			execFileAsync(process.execPath, [script, "--apply", "--dry-run"], {
				cwd: backendDir,
			}),
		(error) => error.code !== 0 && /Choose either/.test(error.stderr)
	);

	const invalidValue = "SENTINEL-INVALID-KEY-VALUE";
	await assert.rejects(
		() =>
			execFileAsync(process.execPath, [script], {
				cwd: backendDir,
				env: {
					...process.env,
					API_KEY_ENCRYPTION_KEY: invalidValue,
					MONGODB_URI: "",
					MONGODB_MODELS_URI: "",
				},
			}),
		(error) =>
			error.code !== 0 &&
			/API_KEY_ENCRYPTION_KEY is missing or invalid/.test(error.stderr) &&
			!error.stderr.includes(invalidValue)
	);

	await assert.rejects(
		() =>
			execFileAsync(process.execPath, [script], {
				cwd: backendDir,
				env: {
					...process.env,
					API_KEY_ENCRYPTION_KEY: "",
					MONGODB_URI: "",
					MONGODB_MODELS_URI: "",
				},
			}),
		(error) =>
			error.code !== 0 &&
			/API_KEY_ENCRYPTION_KEY is missing or invalid/.test(error.stderr)
	);
});
