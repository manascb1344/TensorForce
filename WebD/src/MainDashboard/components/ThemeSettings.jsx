import React, { useCallback, useEffect, useRef } from "react";
import { LuX } from "react-icons/lu";
import { themeColors } from "../../constants/navigation";
import { useStateContext } from "../contexts/ContextProvider";

const modes = [
	{ value: "Dark", label: "Dark" },
	{ value: "Light", label: "Light" },
];

const ThemeSettings = () => {
	const { currentColor, currentMode, setColor, setMode, setThemeSettings } =
		useStateContext();

	const close = useCallback(() => setThemeSettings(false), [setThemeSettings]);
	const dialogRef = useRef(null);
	const closeButtonRef = useRef(null);
	const restoreFocusRef = useRef(null);

	useEffect(() => {
		restoreFocusRef.current = document.activeElement;
		closeButtonRef.current?.focus();
		const handleKeyDown = (event) => {
			if (event.key === "Escape") {
				close();
				return;
			}
			if (event.key !== "Tab") return;
			const dialog = dialogRef.current;
			if (!dialog) return;
			const focusable = [...dialog.querySelectorAll(
				'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
			)].filter((element) => element.getClientRects().length > 0);
			if (focusable.length === 0) {
				event.preventDefault();
				dialog.focus();
				return;
			}
			const first = focusable[0];
			const last = focusable[focusable.length - 1];
			if (event.shiftKey && document.activeElement === first) {
				event.preventDefault();
				last.focus();
			} else if (!event.shiftKey && document.activeElement === last) {
				event.preventDefault();
				first.focus();
			}
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => {
			window.removeEventListener("keydown", handleKeyDown);
			restoreFocusRef.current?.focus?.();
		};
	}, [close]);

	return (
		<div className="fixed inset-0 z-50">
			<div
				aria-hidden="true"
				onClick={close}
				className="absolute inset-0 bg-page opacity-70"
			/>
			<aside
				ref={dialogRef}
				role="dialog"
				aria-modal="true"
				aria-label="Theme settings"
				tabIndex={-1}
				className="absolute inset-y-0 right-0 flex w-full max-w-xs flex-col border-l border-line bg-card"
			>
				<div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-4">
					<h2 className="text-md font-semibold text-fg">Settings</h2>
					<button
						ref={closeButtonRef}
						type="button"
						onClick={close}
						aria-label="Close theme settings"
						className="inline-flex h-9 w-9 items-center justify-center rounded-md text-secondary hover:bg-raised hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
					>
						<LuX size={18} aria-hidden="true" />
					</button>
				</div>

				<div className="min-h-0 flex-1 overflow-y-auto p-4">
					<section aria-label="Mode" className="mb-6">
						<h3 className="mb-3 text-sm font-medium text-fg">
							Mode
						</h3>
						<div className="flex flex-col gap-2">
							{modes.map((mode) => (
								<label
									key={mode.value}
									className="flex h-10 cursor-pointer items-center gap-3 rounded-md px-3 text-sm text-secondary hover:bg-raised hover:text-fg focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus"
								>
									<input
										type="radio"
										name="theme-mode"
										value={mode.value}
										checked={currentMode === mode.value}
										onChange={() => setMode(mode.value)}
										className="h-4 w-4 accent-[var(--color-accent)]"
									/>
									{mode.label}
								</label>
							))}
						</div>
					</section>

					<section aria-label="Accent color">
						<h3 className="mb-3 text-sm font-medium text-fg">
							Accent color
						</h3>
						<div className="flex flex-wrap gap-3">
							{themeColors.map((option) => {
								const isActive = option.color === currentColor;
								return (
									<button
										key={option.color}
										type="button"
										aria-label={`Accent ${option.name}`}
										aria-pressed={isActive}
										onClick={() => setColor(option.color)}
										className={`flex h-10 w-10 items-center justify-center rounded-full border-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
											isActive
												? "border-fg"
												: "border-transparent hover:border-line"
										}`}
										style={{
											backgroundColor: option.color,
										}}
									>
										{isActive && (
											<svg
												aria-hidden="true"
												width="16"
												height="16"
												viewBox="0 0 16 16"
												fill="none"
											>
												<path
													d="M3.5 8.5 6.5 11.5 12.5 4.5"
													stroke="var(--color-on-accent)"
													strokeWidth="2"
													strokeLinecap="round"
													strokeLinejoin="round"
												/>
											</svg>
										)}
									</button>
								);
							})}
						</div>
					</section>
				</div>
			</aside>
		</div>
	);
};

export default ThemeSettings;
