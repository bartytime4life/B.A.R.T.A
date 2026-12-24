# The supplier portal

Give a supplier its own sign-in, and it answers orders, announces shipments and writes to you in one place. It is part of the app and runs on the same computer.

![The supplier portal shows one supplier its own open orders, what needs an answer and the latest messages](../images/supplier-portal.png)

## What a supplier can see

A supplier account sees **only its own orders**, and only once you have issued them. It sees the items, quantities, prices, dates and messages of those orders.

It never sees other suppliers, your stock, your budgets, your forecasts, approvals or internal notes such as the project and cost center.

## Set it up

1. Suppliers connect from outside, so the app needs a secure address first. Follow [Use it from other devices](other-devices.md).
2. Save the supplier under **Suppliers**.
3. Choose **Settings → Add member**, pick the role **Supplier** and choose the supplier that this person works for. You can add several people for the same supplier.
4. Give them the address, the login and the first password. They can change the password themselves.
5. Send them the short guide [For suppliers](for-suppliers.md). They also find it under **Help** when they sign in.

To stop access, open the account and set **Access** to **Disabled**. It signs them out at once.

## Work with the answers

Open **Suppliers → Supplier activity** to see every order with its answer, its shipments and the latest message.

| The supplier | What you do |
| --- | --- |
| **Confirms** | Nothing. The order counts on that date in your stock forecast. |
| **Asks for another date** | **Accept delivery date**, or **Request new response** and say why. |
| **Declines** | The order stops counting as supply, so a shortage shows up straight away. Cancel it and order elsewhere, or ask them to answer again. |
| **Announces a shipment** | When it arrives, pick that shipment in **Receive items**. |
| **Sends a message** | **Send message** answers it. Everyone at that supplier can read it, so keep internal notes out. |

A date that you accept is used in your stock forecast. The order keeps its original due date, so the [scorecard](suppliers.md#scorecards) still measures what was first agreed.

## Reminders

Once a day the app reminds a supplier in the portal about orders it has not answered, and about confirmed deliveries that are due within two days or late. It stays quiet if something already happened on that order that day.

Messages stay inside the portal unless you connect a service that forwards them, for example as email. That needs someone technical. The details are in [Buying in detail](../reference/buying.md#communications).
