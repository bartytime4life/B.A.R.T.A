# Glossary

| Term | Meaning |
| --- | --- |
| **Booked value** | The original value of confirmed and sent orders, before tax and freight |
| **Central Storage Backup** | The suite app that makes daily backups and handles updates on Windows |
| **Check records** | A status meaning the apps disagree about an order, or a record is missing |
| **Confirm** | Turn a quote into a booked order in Sales. Production is not told yet |
| **Demand Desk, or Desk** | Production Demand Desk, the production planning app |
| **Dispatch** | A shipment that has left the dock |
| **Feed** | The files an app publishes for the others to read |
| **Fulfilled** | Demand Desk reports every unit delivered, net of returns, and the records agree |
| **Host** | The one computer that runs Sales |
| **Ledger** | The Accounting app |
| **Planning horizon** | The range of weeks Demand Desk plans for. A due date must be inside it |
| **POS token** | The private password that lets Sales send orders to Demand Desk |
| **Publish** | What an app does when it writes its latest records to the shared folder |
| **Reference** | The order number plus a unique ending, such as `SO-1001-3ec8666b` |
| **Remaining** | Units still to be packed for an order |
| **Shared site folder** | The folder all connected apps use, holding `site.json` and `outbox` |

## Record numbers

| Starts with | Record | Belongs to |
| --- | --- | --- |
| `SO-` | Quote or sales order | Sales |
| `CUS-` | Customer | Accounting |
| `DS-` | One sale in the production plan | Demand Desk |
| `MR-` | Material requirement | Demand Desk |
| `PR-` | Purchase request | Purchasing |
| `PO-` | Purchase order. A customer's own PO number is separate | Purchasing |
| `GR-` | Goods receipt | Purchasing |
| `AV-` | Arrival at the dock, including returns | Shipping |
| `SH-` | Shipment | Shipping |

See [how they connect](../../docs/how-it-works.md#one-order-from-start-to-finish).
