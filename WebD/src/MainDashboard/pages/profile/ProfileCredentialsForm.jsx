import React from "react";
import { Button, Field } from "../../../components/ui";

const ProfileCredentialsForm = ({
	draftKey,
	draftSecret,
	onKeyChange,
	onSecretChange,
	saveError,
	saving,
	onSubmit,
	onCancel,
}) => (
	<form
		onSubmit={onSubmit}
		className="flex flex-col gap-3 border-t border-line pt-4"
		noValidate
	>
		<Field
			label="API key"
			htmlFor="profile-api-key"
			value={draftKey}
			onChange={onKeyChange}
			autoComplete="off"
			required
			disabled={saving}
		/>
		<Field
			label="API secret"
			htmlFor="profile-api-secret"
			type="password"
			value={draftSecret}
			onChange={onSecretChange}
			autoComplete="off"
			required
			disabled={saving}
		/>
		{saveError && (
			<p role="alert" className="text-sm text-negative">
				{saveError}
			</p>
		)}
		<div className="flex flex-wrap items-center gap-2">
			<Button type="submit" loading={saving} disabled={saving}>
				Save credentials
			</Button>
			<Button variant="ghost" onClick={onCancel} disabled={saving}>
				Cancel
			</Button>
		</div>
	</form>
);

export default ProfileCredentialsForm;
