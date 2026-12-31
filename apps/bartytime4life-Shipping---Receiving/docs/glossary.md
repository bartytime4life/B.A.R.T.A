# Glossary

The words and numbers you meet in the app and in these guides.

## Words

| Word | What it means here |
| --- | --- |
| **Arrival** | Something that came in through the dock door: a delivery from a vendor, or goods a customer sent back |
| **Shipment** | Something that went out: a sale, or goods you sent back to a vendor |
| **Receipt** | Purchasing Manager's record that puts an arrival into stock. One arrival can only be posted once |
| **Posted** | The receipt exists, and the units are in stock |
| **Expected** | Ordered, and neither received nor counted at the dock yet |
| **Packed** | In a box and held for its order, but still in the building |
| **Fulfilled** | Left the building and counted by the desk. It's out of stock |
| **Damaged** | Arrived broken. It counts as arrived, and stays out of stock unless someone decides otherwise |
| **Lot** | A batch from the vendor. Items tracked by lot need its number on every arrival |
| **Serial number** | The number of one single unit. It can't be used twice |
| **Vendor** | Who you buy from |
| **Customer** | Who you sell to |
| **The desk** | Short for the Production Demand Desk. It plans what to build and keeps finished goods |
| **Check** | Two apps' numbers that should agree and don't. See [Checks](checks.md) |
| **Shared folder** | The one folder that the connected apps use together, such as `C:\SiteData`. It holds what they pass each other, and this app's records. The settings call it the *data root* |
| **Outbox** | The part of the shared folder where each app puts what the others may read |
| **Fingerprint** | A long number worked out from a file's contents, also called SHA-256. If one letter in the file changes, so does the fingerprint |
| **Draft** | A form you've started and not saved |
| **Suite** | The thirteen business apps and their backup. Eight of the apps share a folder |
| **Ask Qwen** | An optional AI helper that runs on your own PC. [How it works](ask-qwen.md) |
| **Admin** | Someone who can do everything, including adding people |

## Numbers

Every record has a number that's never used twice, not even after it's cancelled. The letters say what it is, and which app keeps it.

| Starts with | What it is | Kept by |
| --- | --- | --- |
| **AV-** | Arrival, or a customer's return | Shipping & Receiving |
| **SH-** | Shipment, or a return to a vendor | Shipping & Receiving |
| **PO-** | Purchase order | Purchasing Manager |
| **PR-** | Request to buy something | Purchasing Manager |
| **GR-** | Receipt into stock | Purchasing Manager |
| **VEN-** | Vendor | Purchasing Manager |
| **DS-** | Sale or forecast. One for each product on an order | Production Demand Desk |
| **MR-** | Parts needed for a build | Production Demand Desk |
| **CUS-** | Customer | Accounting |
| **VI-** | Bill from a vendor | Accounting |
| **PAY-** | Payment to a vendor | Accounting |
| **SO-** | A customer's order | Sales |
| **R15** to **R18** | The [checks](checks.md) between the dock and the other apps | |

Items have no fixed letters. You choose them in Purchasing Manager and the desk, for example `WHEEL-29`.

The same words in the shared rules, for developers: [alignment/glossary.md](alignment/glossary.md).
