import { useState } from "react";
import { toast } from "react-toastify";
import * as api from "../../../lib/api";
import {
	describeSaveError,
	validateCredentialDraft,
} from "./profileCredentials.js";

export function useCredentialForm({ email, onSaved }) {
	const [showForm, setShowForm] = useState(false);
	const [draftKey, setDraftKey] = useState("");
	const [draftSecret, setDraftSecret] = useState("");
	const [saving, setSaving] = useState(false);
	const [saveError, setSaveError] = useState(null);

	const openForm = () => {
		setDraftKey("");
		setDraftSecret("");
		setSaveError(null);
		setShowForm(true);
	};

	const closeForm = () => {
		setDraftKey("");
		setDraftSecret("");
		setSaveError(null);
		setShowForm(false);
	};

	const handleSave = async (event) => {
		event.preventDefault();
		if (!email) {
			setSaveError("Sign in before updating credentials.");
			return;
		}
		const apiKey = draftKey.trim();
		const apiSecretKey = draftSecret.trim();
		const validationError = validateCredentialDraft(
			apiKey,
			apiSecretKey
		);
		if (validationError) {
			setSaveError(validationError);
			return;
		}
		setSaving(true);
		setSaveError(null);
		try {
			await api.updateKeys({ apiKey, apiSecretKey });
			toast.success("Credentials updated.");
			setShowForm(false);
			setDraftKey("");
			setDraftSecret("");
			onSaved();
		} catch (err) {
			setSaveError(describeSaveError(err));
		} finally {
			setSaving(false);
		}
	};

	return {
		showForm,
		draftKey,
		draftSecret,
		saving,
		saveError,
		openForm,
		closeForm,
		setDraftKey,
		setDraftSecret,
		handleSave,
	};
}
