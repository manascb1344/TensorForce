import emailjs from "@emailjs/browser";
import { emailjs as emailjsConfig } from "../../config.js";

export function sendContactEmail(formElement) {
	return emailjs.sendForm(
		emailjsConfig.serviceId,
		emailjsConfig.templateId,
		formElement,
		emailjsConfig.publicKey
	);
}
