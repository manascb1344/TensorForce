import React from "react";
import { useAuth0 } from "../../auth/AuthProvider";
import * as api from "../../lib/api";
import useApi from "../../hooks/useApi";
import {
	Button,
	Card,
	PageHeader,
	StateMessage,
} from "../../components/ui";
import ProfileCredentialsForm from "./profile/ProfileCredentialsForm";
import ProfileIdentityCard from "./profile/ProfileIdentityCard";
import {
	KEY_MASK,
	deriveKeyStatus,
} from "./profile/profileCredentials";
import { useCredentialForm } from "./profile/useCredentialForm";

const Profile = () => {
	const { user } = useAuth0();
	const email = user?.email;

	const fetcher = (signal) =>
		email
			? api.getKeys(email, signal).then(deriveKeyStatus)
			: Promise.resolve({ hasApiKey: false, hasApiSecretKey: false });
	const { data, loading, error, retry } = useApi(fetcher, [email], {
		enabled: Boolean(email),
	});

	const {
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
	} = useCredentialForm({ email, onSaved: retry });

	const hasApiKey = Boolean(data?.hasApiKey);
	const hasApiSecretKey = Boolean(data?.hasApiSecretKey);

	return (
		<div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 sm:p-6">
			<PageHeader
				title="Profile"
				description="Your account details and Alpaca API credentials."
			/>

			<ProfileIdentityCard user={user} email={email} />

			<Card className="flex flex-col gap-4 p-5">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<h2 className="text-base font-semibold text-fg">
						Alpaca credentials
					</h2>
					<Button
						variant="secondary"
						onClick={openForm}
						disabled={!email}
					>
						Update credentials
					</Button>
				</div>

				{!email && (
					<StateMessage
						state="error"
						title="Sign in required"
						message="Sign in to view and update your Alpaca credentials."
					/>
				)}

				{email && loading && <StateMessage state="loading" />}

				{email && !loading && error && (
					<StateMessage
						state="error"
						title="Could not load credentials"
						message={error.message}
						onRetry={retry}
					/>
				)}

				{email && !loading && !error && (
					<dl className="grid gap-4 sm:grid-cols-2">
						<div className="min-w-0">
							<dt className="text-sm text-muted">API key</dt>
							<dd className="num mt-1 flex items-center gap-2 truncate text-sm text-fg">
								{hasApiKey ? (
									<>
										<span aria-hidden="true" className="tracking-widest">
											{KEY_MASK}
										</span>
										<span>Configured</span>
									</>
								) : (
									"Not set"
								)}
							</dd>
						</div>
						<div className="min-w-0">
							<dt className="text-sm text-muted">API secret</dt>
							<dd className="num mt-1 flex items-center gap-2 truncate text-sm text-fg">
								{hasApiSecretKey ? (
									<>
										<span aria-hidden="true" className="tracking-widest">
											{KEY_MASK}
										</span>
										<span>Configured</span>
									</>
								) : (
									"Not set"
								)}
							</dd>
						</div>
					</dl>
				)}

				{showForm && email && (
					<ProfileCredentialsForm
						draftKey={draftKey}
						draftSecret={draftSecret}
						onKeyChange={(event) => setDraftKey(event.target.value)}
						onSecretChange={(event) =>
							setDraftSecret(event.target.value)
						}
						saveError={saveError}
						saving={saving}
						onSubmit={handleSave}
						onCancel={closeForm}
					/>
				)}
			</Card>
		</div>
	);
};

export default Profile;
