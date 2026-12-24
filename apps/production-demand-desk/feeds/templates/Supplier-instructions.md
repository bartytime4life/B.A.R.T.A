# Shipment updates

Update the shared shipments.csv in place. Keep the header and save as UTF-8 CSV.

| Column | What to enter |
| --- | --- |
| reference | The exact shipment reference agreed with the buyer. Keep leading zeros. |
| status | scheduled, in_transit, out_for_delivery, delayed, exception or delivered |
| observedAt | The time of this update, including the UTC offset. Use a newer time for each revision. |
| eta | The latest expected delivery date and time with its UTC offset. |

Use plain text for all columns. A valid timestamp looks like `2026-12-21T14:30:00-06:00`. Edit the shipment row or append a newer one. If a delay has no estimated arrival, use delayed and leave eta empty. For delivered, use the actual delivery time in observedAt and leave eta empty.

Use a separate reference for each independently arriving shipment. Keep the example file separate from live data.
