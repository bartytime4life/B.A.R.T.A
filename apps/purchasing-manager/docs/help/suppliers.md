# Suppliers and scorecards

Keep supplier details in one place, see who really delivers, and decide who you may buy from.

## Supplier records

**Suppliers** holds the name, category, email, contact, payment terms and notes of each supplier. Choose **Add supplier**, or **Import list** to load many at once from a spreadsheet.

The name is what links a supplier to its orders, items and scorecard, so spell it the same way everywhere. Each supplier also gets a number such as VEN-0001 by itself. The other apps use that number, so two companies with similar names are never mixed up.

You can also order from a name that you have not saved. It gets a scorecard, but no contact details.

## Scorecards

**Scorecards** works out how each supplier performs from the orders and deliveries you record. Nobody has to fill anything in.

![Scorecards rank suppliers by on-time delivery, price against the benchmark and risk](../images/scorecards.png)

| Measure | How it is worked out |
| --- | --- |
| On time | Orders fully received by their due date, out of all that were due. An order that is still open after its date counts as a miss. |
| Price variance | What you paid against the item's price in Inventory when the order was issued. Above zero means you paid more. |
| Overdue | Open orders past their due date. |
| Risk | **High**, **Watch**, **Reviewed** or **Unreviewed**. Late deliveries and open quality problems raise it by themselves. |

Open a supplier to see the orders behind each figure, and choose **Review risk** to record your own judgement with a follow-up date. A risk mark is advice. It does not block orders.

## Backup suppliers

An item can have a second approved source, with its lead time, price and capacity. This is what makes the recovery advice in the app useful. Choose **Continuity** on this page, pick the material and choose **Add alternate**. [Risk and recovery](risk.md) covers the rest.

## Qualify new suppliers

Use this when suppliers must send certificates or insurance before you buy from them.

1. Choose **Qualification**, then the supplier, then **Start onboarding**. List the certificates, documents and insurance you need.
2. The supplier, or you on their behalf, completes the business profile and uploads each document as a PDF, PNG or JPEG of up to 3 MB.
3. Someone with the Quality role checks each document and chooses **Verify** or **Return**. For insurance they also record how the insurer confirmed it. Nobody can verify a document that they uploaded.
4. An Approver chooses **Qualify supplier** and sets the date until which it counts.

While a supplier is being checked, new orders, contracts and awards to them are refused. Deliveries that are already on order can still come in. A reminder appears 30 days and 7 days before a document or approval runs out, on its last day, and once it has expired.

By default this applies only to suppliers you enroll. **Qualification policy** can require it for all of them.

## Help a supplier improve

**Development** keeps audits, improvement plans, goals and evaluations for each supplier.

- An **audit** with a finding opens an improvement plan.
- An **evaluation** scores quality, delivery, service and value from 1 to 5. The result is out of 100.
- A **goal** has a starting value, a target and a date, such as on-time delivery from 80 to 95 percent.

Suppliers with a [portal](supplier-portal.md) account can answer plans and report progress on goals. They never see your audit notes or evaluations. Someone on your side confirms that the work was effective before it closes.

The exact rules for all of this are in [Buying in detail](../reference/buying.md).
