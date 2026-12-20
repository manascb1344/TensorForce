# WebD layout contract

Layout: Dashboard shell — fixed 260px sidebar on lg+, off-canvas drawer under lg with scrim; 56px sticky topbar; document owns the main vertical scroll; sidebar nav owns only its own overflow; no nested same-direction page scroll.

Layout: Workspace cards — responsive single-column stack at 390px and grid at lg+; each card uses shared radius/border/shadow tokens; headings use the shared PageHeader or card-title rhythm; no card-in-card nesting.

Layout: Data tables — swipeable in-container horizontal scroll with a visible scrollbar cue at 390px; page never overflows horizontally; filters and pagination stay below the table in the normal document flow.

Layout: Financials — search/quote/order header across the top, chart plus quote/profile grid below; chart container has an explicit 520px height at all breakpoints; Search symbol label is visible above its input.

Layout: Theme settings — right-side dialog over a dim scrim with Escape, backdrop close, focus trap, initial focus on the close button and focus restoration on close.

Layout: Landing — full-width section stacks inside the shared container gutter; hero is two-column at lg+ and single-column at 390px; primary CTA is the only accent-filled control per view.
