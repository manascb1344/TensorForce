import React from "react";
import { Card } from "../../../components/ui";
import { getInitials } from "./profileCredentials.js";

const ProfileIdentityCard = ({ user, email }) => {
	const initials = getInitials(user?.name ?? "?");

	return (
		<Card className="flex flex-wrap items-center gap-4 p-5">
			<span
				aria-hidden="true"
				className="flex h-14 w-14 items-center justify-center rounded-full bg-raised text-base font-medium text-secondary"
			>
				{initials}
			</span>
			<div className="min-w-0">
				<p className="truncate text-base font-semibold text-fg">
					{user?.name ?? "Not signed in"}
				</p>
				<p className="truncate text-sm text-secondary">
					{email ?? "Sign in to manage your credentials."}
				</p>
			</div>
		</Card>
	);
};

export default ProfileIdentityCard;
