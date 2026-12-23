# Suppliers and deliveries

Link an order to a tracking number or a supplier's file, and the plan changes when the delivery date does.

```mermaid
flowchart LR
    DHL["DHL tracking"] --> Desk
    Sheet["Private Google Sheet"] --> Desk
    CSV["CSV in a OneDrive or<br>Google Drive folder"] --> Desk
    Desk["Open order<br>gets a new arrival"] --> Plan["Plan runs again"] --> Alert["Overview shows<br>what changed"]
```

All of these are optional. You can also type an arrival date by hand.

## Live carrier and supplier feeds

Open **Purchasing → Suppliers** to connect OneDrive and Google Drive separately. Use the account syncing each drive. Google Drive requests read-only metadata access through rclone. Select **Check all Google Drive profiles** to test ten temporary folders and shipment files. **Drive alerts** and the Windows tray show both providers. See the [connection guide](../feeds/README.md#private-monitoring).

Under **Purchasing → Suppliers**, choose **OneDrive** or **Google Drive** in **Shipment folder** when adding a supplier. For an existing supplier, change its folder and select **Save supplier**. Existing suppliers default to OneDrive. Check the path under **Synced supplier file** and give the supplier the current location. Switching leaves files and permissions on the previous drive intact. Enter a shipment reference when creating a PO to connect it automatically. See [drive setup](../feeds/README.md#google-drive-options), [supplier instructions](../feeds/templates/Supplier-instructions.md) and the [example](../feeds/templates/example.csv).

Open [the connector guide](../feeds/README.md) for direct DHL tracking, private Google Sheets, synced supplier CSVs and optional custom feeds. In **Purchasing → Carrier tracking & supplier ETAs**, link an open PO to a carrier tracking number or supplier shipment reference. Both can be linked to the same PO. The desk needs a planning Monday, a time zone and a running local server. Use one PO per separately arriving shipment.

Automatic scheduling uses only stock and confirmed inbound quantities for an item with an open tracked PO. This prevents a speculative replacement purchase from hiding a delay. The rule applies to all products using that item, including demand beyond the shipment quantity. Record additional purchases explicitly. Review only remains unconstrained.

**Overview** shows inbound changes. **Purchasing** shows connections and history. Each accepted event recalculates the plan and refreshes open views. A simulation with unsaved edits shows a notice instead. Exact deliveries outside the horizon remain visible but unavailable until the horizon includes them. Locked production stays fixed with conflict warnings.

**Overview → Production schedule** lists changes and constraints. The weekly planner shows every batch. Order means confirmed demand, Plan includes forecast and finished stock replenishment, Parts represents assemble-to-order preparation, and Safety represents a component buffer. Negative finished balances show backlog. Late jobs keep their original due dates. Unscheduled units remain visible and generate no execution releases or associated planned costs. Check those exceptions before promising dates. Approval holds remain in effect.

Changes to demand, stock, orders or settings regenerate the plan. This does not change customer commitments, post inventory movements, book resources in the prototype database or send purchase orders.

![Purchasing](img/purchasing.png)
