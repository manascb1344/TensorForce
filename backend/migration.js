import {
	parseEncryptionKey,
	encryptSecret,
	decryptSecret,
	secretFingerprint,
	isEncrypted,
} from "./crypto.js";

const normalizeEmail = (value) =>
	typeof value === "string" ? value.trim().toLowerCase() : "";

const resolveKey = (key) => {
	if (Buffer.isBuffer(key)) {
		if (key.length !== 32) throw new Error("Invalid encryption key");
		return key;
	}
	return parseEncryptionKey(key);
};

const fetchDocs = async (Model) => {
	if (!Model || typeof Model.find !== "function") return [];
	const query = Model.find({});
	if (query && typeof query.lean === "function") {
		return query.lean();
	}
	return query;
};

const encryptWithVerification = (plaintext, { key, keyId, aad }) => {
	const encrypted = encryptSecret(plaintext, { key, keyId, aad });
	const roundtrip = decryptSecret(encrypted, {
		key,
		aad,
		allowLegacyPlaintext: false,
	});
	if (roundtrip !== plaintext) {
		throw new Error("Key encryption roundtrip verification failed");
	}
	return encrypted;
};

export async function migrateKeys({
	UserDetails,
	ModelDetails,
	key,
	keyId = "v1",
	apply = false,
	logger,
} = {}) {
	const resolvedKey = resolveKey(key);
	const log = logger || { info() {} };

	const summary = {
		apply: Boolean(apply),
		userDocumentsScanned: 0,
		userEntriesChanged: 0,
		userKeysEncrypted: 0,
		fingerprintsBackfilled: 0,
		modelDocumentsScanned: 0,
		modelDocumentsChanged: 0,
		buyersConverted: 0,
		buyersLinked: 0,
		buyersDeduped: 0,
	};

	const userDocs = await fetchDocs(UserDetails);
	const userByFingerprint = new Map();
	const userByEmail = new Map();
	for (const doc of userDocs) {
		summary.userDocumentsScanned += 1;
		const entries = Array.isArray(doc.user) ? doc.user : [];
		for (let index = 0; index < entries.length; index += 1) {
			const entry = entries[index];
			const userId =
				entry.user_id !== undefined && entry.user_id !== null
					? String(entry.user_id)
					: String(doc._id ?? index);
			const updates = {};
			let plainApiKey;
			let changed = false;

			if (typeof entry.apiKey === "string" && entry.apiKey.length > 0) {
				if (isEncrypted(entry.apiKey)) {
					plainApiKey = decryptSecret(entry.apiKey, {
						key: resolvedKey,
						aad: `user:${userId}:apiKey`,
						allowLegacyPlaintext: false,
					});
				} else {
					plainApiKey = entry.apiKey;
					updates.apiKey = encryptWithVerification(entry.apiKey, {
						key: resolvedKey,
						keyId,
						aad: `user:${userId}:apiKey`,
					});
					summary.userKeysEncrypted += 1;
					changed = true;
				}
			}

			if (
				typeof entry.apiSecretKey === "string" &&
				entry.apiSecretKey.length > 0
			) {
				if (isEncrypted(entry.apiSecretKey)) {
					decryptSecret(entry.apiSecretKey, {
						key: resolvedKey,
						aad: `user:${userId}:apiSecretKey`,
						allowLegacyPlaintext: false,
					});
				} else {
					updates.apiSecretKey = encryptWithVerification(
						entry.apiSecretKey,
						{
							key: resolvedKey,
							keyId,
							aad: `user:${userId}:apiSecretKey`,
						}
					);
					summary.userKeysEncrypted += 1;
					changed = true;
				}
			}

			if (
				(!entry.apiKeyFingerprint || entry.apiKeyFingerprint === "") &&
				plainApiKey !== undefined
			) {
				updates.apiKeyFingerprint = secretFingerprint(plainApiKey, resolvedKey);
				summary.fingerprintsBackfilled += 1;
				changed = true;
			}

			const resolvedFingerprint =
				updates.apiKeyFingerprint ||
				entry.apiKeyFingerprint ||
				(plainApiKey !== undefined
					? secretFingerprint(plainApiKey, resolvedKey)
					: undefined);
			const entryEmail = normalizeEmail(entry.email);
			if (resolvedFingerprint && entry.user_id !== undefined && entry.user_id !== null) {
				userByFingerprint.set(String(resolvedFingerprint), entry.user_id);
			}
			if (entryEmail && entry.user_id !== undefined && entry.user_id !== null) {
				userByEmail.set(entryEmail, entry.user_id);
			}

			if (!changed) continue;
			summary.userEntriesChanged += 1;
			if (!apply) continue;

			const hasUserId =
				entry.user_id !== undefined && entry.user_id !== null;
			const filter = hasUserId
				? { "user.user_id": entry.user_id }
				: { _id: doc._id };
			const prefix = hasUserId ? "user.$" : `user.${index}`;
			const set = {};
			for (const [field, value] of Object.entries(updates)) {
				set[`${prefix}.${field}`] = value;
			}
			await UserDetails.updateOne(filter, { $set: set });
		}
	}

	const modelDocs = await fetchDocs(ModelDetails);
	for (const doc of modelDocs) {
		summary.modelDocumentsScanned += 1;
		const buyers = Array.isArray(doc.buyers) ? doc.buyers : [];
		const converted = [];
		const seenFingerprints = new Set();
		const seenEmails = new Set();
		let docChanged = false;

		for (const buyer of buyers) {
			const hasStoredSecret =
				buyer.apiKey !== undefined || buyer.apiSecretKey !== undefined;
			const needsFingerprint =
				(!buyer.apiKeyFingerprint || buyer.apiKeyFingerprint === "") &&
				typeof buyer.apiKey === "string" &&
				buyer.apiKey.length > 0;
			const legacyChange = hasStoredSecret || needsFingerprint;

			let fingerprint = buyer.apiKeyFingerprint;
			if (needsFingerprint) {
				let plainApiKey = buyer.apiKey;
				if (isEncrypted(plainApiKey)) {
					plainApiKey = decryptSecret(plainApiKey, {
						key: resolvedKey,
						aad: `buyer:${doc.model_id}:apiKey`,
						allowLegacyPlaintext: false,
					});
				}
				fingerprint = secretFingerprint(plainApiKey, resolvedKey);
			}

			const next = {};
			if (buyer.email) next.email = buyer.email;
			if (fingerprint) next.apiKeyFingerprint = fingerprint;
			if (buyer.purchasedAt !== undefined) {
				next.purchasedAt = buyer.purchasedAt;
			} else if (legacyChange) {
				next.purchasedAt = new Date();
			}
			let resolvedUserId = buyer.userId;
			if (
				(resolvedUserId === undefined || resolvedUserId === null) &&
				fingerprint &&
				userByFingerprint.has(String(fingerprint))
			) {
				resolvedUserId = userByFingerprint.get(String(fingerprint));
			}
			if (
				(resolvedUserId === undefined || resolvedUserId === null) &&
				next.email
			) {
				const emailMatch = userByEmail.get(normalizeEmail(next.email));
				if (emailMatch !== undefined) resolvedUserId = emailMatch;
			}
			if (resolvedUserId !== undefined && resolvedUserId !== null) {
				if (buyer.userId === undefined || buyer.userId === null) {
					summary.buyersLinked += 1;
				}
				next.userId = resolvedUserId;
			}

			const originalKeys = Object.keys(buyer).filter(
				(keyName) => buyer[keyName] !== undefined
			);
			const nextKeys = Object.keys(next).filter(
				(keyName) => next[keyName] !== undefined
			);
			const shapeChanged =
				originalKeys.length !== nextKeys.length ||
				nextKeys.some((keyName) => buyer[keyName] === undefined);

			const fingerprintKey = fingerprint ? String(fingerprint) : null;
			const emailKey = normalizeEmail(next.email);
			const duplicate =
				(fingerprintKey && seenFingerprints.has(fingerprintKey)) ||
				(emailKey && seenEmails.has(emailKey));
			if (duplicate) {
				summary.buyersDeduped += 1;
				docChanged = true;
				continue;
			}
			if (fingerprintKey) seenFingerprints.add(fingerprintKey);
			if (emailKey) seenEmails.add(emailKey);

			if (legacyChange) summary.buyersConverted += 1;
			if (legacyChange || shapeChanged) docChanged = true;
			converted.push(next);
		}

		if (!docChanged) continue;
		summary.modelDocumentsChanged += 1;
		if (apply) {
			await ModelDetails.updateOne(
				{ _id: doc._id },
				{ $set: { buyers: converted } }
			);
		}
	}

	log.info("Key migration completed", { ...summary });
	return summary;
}
