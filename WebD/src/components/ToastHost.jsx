import React from "react";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

const ToastHost = () =>
	ToastContainer ? (
		<ToastContainer
			position="bottom-right"
			newestOnTop
			theme="colored"
		/>
	) : null;

export default ToastHost;
