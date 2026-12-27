# Executive Command Center design review

The first screen should answer three questions within one minute. What needs attention, how long can the team wait, and where can the manager check the evidence? A useful test case is one supplier delay that affects several orders and overlaps a machine outage. Count each order once, retain both causes and make each affected facility easy to find.

## Product references and design choices

These sources informed the following review criteria. They describe design patterns and imply no vendor connection or data access.

| Decision | Reference and application |
| --- | --- |
| Lead with the most consequential exception | [SAP Fiori overview cards](https://www.sap.com/design-system/fiori-design-web/v1-136/page-types/floorplans/overview-page-ovp/overview-page-card) and [Oracle plan exceptions](https://docs.oracle.com/en/cloud/saas/supply-chain-and-manufacturing/25d/faspf/overview-of-plan-exceptions.html) suggest compact summaries with a route to the evidence. Identify the owner, decision deadline and affected commitments before exposing detailed schedules. |
| Preserve context across views | [Foundry object selection](https://www.palantir.com/docs/foundry/workshop-widgets/object-selector) and [Celonis object-centric process mining](https://www.celonis.com/glossary) motivate explicit identifiers linking a notice, lot, job and order. A shared name alone cannot prove a relationship. Preserve the current facility and time scope or label a scope change. |
| Connect plant conditions to work | [Siemens Opcenter Intelligence](https://www.siemens.com/en-us/products/opcenter/manufacturing-intelligence/intelligence-on-premises/) and [IBM Maximo work order management](https://www.ibm.com/docs/en/masv-and-l/maximo-manage/cd?topic=work-order-management) inform a facility summary that leads back to equipment and maintenance records. Show the reporting time. A missing feed provides no proof of uptime. |
| Compare like with like | [Kinaxis sales and operations planning](https://www.kinaxis.com/en/sop) informs comparison of alternatives against one shared starting plan. Put scenario, time, units and cost assumptions beside the numbers. Keep estimated protected contribution separate from actual earnings. |
| Keep evidence legible across devices | [Tableau dashboard guidance](https://help.tableau.com/current/pro/desktop/en-us/dashboards_best_practices.htm) and [Power BI report accessibility](https://learn.microsoft.com/en-us/power-bi/create-reports/desktop-accessibility-creating-reports) support a clear primary message, readable labels, logical focus order and device-specific checks. Provide the numeric result in text wherever a graphic encodes magnitude. |
| Make status and navigation predictable | [Apple accessibility guidance](https://developer.apple.com/design/human-interface-guidelines/accessibility), [Figma variable modes](https://help.figma.com/hc/en-us/articles/15343816063383-Modes-for-variables/) and [Linear search](https://linear.app/docs/search) inform shared semantic styles, visible search and exact-ID lookup. A keyboard shortcut should supplement an on-screen control and respect text entry. |

## Acceptance checks

Apply [WCAG 2.2](https://www.w3.org/TR/WCAG22/) as the accessibility reference. These are review targets. Automated browser checks alone cannot establish conformance.

- At 320, 390, 768, 1024 and 1440 CSS pixels, inspect long identifiers, wrapping, charts, headings and focus rings. At 200% text size check that actions remain reachable. Reflow ordinary content at a width equivalent to 320 CSS pixels.
- Check normal text contrast of at least 4.5 to 1, large text and essential control boundaries at least 3 to 1, and pointer targets at least 24 by 24 CSS pixels or appropriate spacing. Distinguish unavailable, stale, fictional and current values in words. Test reduced motion and forced colors.
- Navigate the briefing, search, incident evidence and recovery comparison by keyboard. Verify visible, unobscured focus and a return path after dismissing dialogs. In a screen reader, check names, heading order, chart alternatives and result updates. Avoid announcing a countdown on every tick.
- Compare two roles on the same synthetic dataset. Inspect the response, suggestions, result counts, exported records and back navigation after sign-out. A narrower role must never receive broader data.
- Ask a manager unfamiliar with the product to identify the urgent decision, its supporting record and the latest intervention time. Record elapsed time and errors. Then ask which costs are estimated and whether an action has actually been authorized. Treat any confusion between proposed and executed work as a release blocker for that workflow.
