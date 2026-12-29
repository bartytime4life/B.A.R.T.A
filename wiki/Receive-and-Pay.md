# Receive a delivery and pay the bill

Three people each record what they know. The app compares the three before money leaves.

```mermaid
flowchart LR
    A["Order<br>Purchasing"] --> D{"Do all three<br>agree?"}
    B["Count<br>Shipping"] --> D
    C["Vendor's bill<br>Accounting"] --> D
    D -->|Yes| E["Pay"]
    D -->|No| F["Operations lists it<br>and Workflow asks someone"]
```

## At the dock

1. In **Shipping & Receiving**, open **Expected** and choose **Record arrival**.
2. Enter what you counted. Damaged units are part of that number.
3. Write the AV number on the packing slip.

## In purchasing

1. In **Purchasing Manager**, open **Receiving → Arrivals to post**.
2. If nobody has booked it in, choose **Record receipt**. If someone has, choose **Review receipts → Link receipt**.

## In accounting

1. In **Accounting**, open **Bills → Orders** and choose **Enter bill**. The form starts with what arrived.
2. Compare it with the vendor's paper. The app notes a different quantity or price.
3. Post it, and pay it when it's due.

## When they don't agree

<img src="../docs/images/screens/operations-overview.webp" width="100%" alt="Operations listing a bill that needs a three-way review">

**Operations** shows the order, the count and the bill beside each other. Call the vendor before you pay. Correct the record in the app where the mistake was made.
