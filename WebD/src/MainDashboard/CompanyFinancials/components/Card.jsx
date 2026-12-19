import React from "react";
import { Card as UiCard } from "../../../components/ui";

const Card = ({ className = "", children, ...rest }) => (
	<UiCard className={`relative p-5 sm:p-6 ${className}`.trim()} {...rest}>
		{children}
	</UiCard>
);

export default Card;
