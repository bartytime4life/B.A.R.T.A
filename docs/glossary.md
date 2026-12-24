# Words we use

One word for one thing, in every app. The longer list for developers is in [the shared glossary](alignment/glossary.md).

## Record numbers

The letters tell you what a record is and where it lives. Numbers are never used twice.

| Starts with | Is | Kept in |
| --- | --- | --- |
| **SO** | A customer order | Sales |
| **DS** | A sale to fulfill. One customer order can have several, one for each product | Production Demand Desk |
| **MR** | Parts a sale needs | Production Demand Desk |
| **PR** | A purchase request | Purchasing Manager |
| **PO** | A purchase order | Purchasing Manager |
| **AV** | An arrival at the dock | Shipping & Receiving |
| **GR** | A receipt into stock | Purchasing Manager |
| **SH** | A shipment | Shipping & Receiving |
| **VI** | A vendor bill | Ledger |
| **PAY** | A payment to a vendor | Ledger |
| **VEN** | A vendor | Purchasing Manager |
| **CUS** | A customer | Ledger |
| **WO** | A work order for a machine | Maintenance |
| **MRQ** | A request to look at a spare part that runs low | Maintenance |
| **CS** | A safety record, such as an inspection or an incident | Compliance & Safety |

## Work

| Word | Meaning |
| --- | --- |
| **Access** | What an account may do: **Manager**, **Member** or **Read only** |
| **Activity** | The history of one task: who did what and when, with notes |
| **Blocked** | Someone is waiting for something. The task stays open and says what for |
| **Cannot be checked now** | The files behind a task are missing or damaged, so nobody can say whether it is done |
| **Closed** | A person ended the task and gave a reason. It comes back if the facts change |
| **Duty** | A part of the work somebody looks after, such as Buyer or Receiver. It decides which tasks are in **My work** |
| **Finished** | The records show that the step is done |
| **Hand over** | Give a task to somebody else |
| **High priority** | Trouble that gets worse with time |
| **Marked done** | A person confirmed something that the records cannot show |
| **Order progress** | One sale with everything that belongs to it |
| **Record** | One order, request, arrival, shipment, bill or payment in one of the apps |
| **Task** | One step that somebody has to take |

## Goods and money

| Word | Meaning |
| --- | --- |
| **Arrival** | Goods that reached the dock. They are not in stock yet |
| **Credit** | Money you give back to a customer, for example after a return |
| **Customer invoice** | Your request for payment to a customer. Private to Ledger |
| **Fulfilled** | Every unit of the sale has left |
| **Packed** | Ready to go, but still at the dock |
| **Receipt** | Goods that Purchasing counted into stock |
| **Requirement** | The number of parts that are still needed after stock and open orders |
| **Shipped** | Has left the dock |
| **Three-way review** | Comparing the order, the receipt and the vendor’s bill. All three should agree |
| **Vendor** | A company you buy from |
| **Vendor bill** | A vendor’s request for payment |
| **Void** | Canceled after it was entered. It stays visible but no longer counts |

## Behind the scenes

| Word | Meaning |
| --- | --- |
| **Ask Qwen** | The optional assistant for text. It runs on the host, with a program called Ollama |
| **Backup** | A dated ZIP file with a copy of every app’s data |
| **Batch** | One published file with one or more records. It never changes afterwards |
| **Checksum**, **fingerprint** or **SHA-256** | A long number calculated from a file. If one character changes, the number changes |
| **Connection** or **feed** | The files one app shares |
| **Draft** | Text that was typed but not saved. It is not a record |
| **Host** | The computer Workflow runs on |
| **Manifest** | The list of all files an app has published, with their checksums |
| **Outbox** | The folder in which one app publishes its records for the others |
| **Site** | One business. All its apps share one site folder |
| **Site ID** | The short name of the site in `site.json`, such as `smoky-hill-cycles`. It never changes |
| **Site folder** or **data root** | The folder on the host that holds the outboxes and `site.json` |
| **VPN** | A private connection into your office network from anywhere |

**Next:** [what creates a task](tasks.md).
