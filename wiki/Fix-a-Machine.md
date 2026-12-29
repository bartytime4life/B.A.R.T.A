# Fix a machine safely

From "the press sounds wrong" to a finished repair, with a technician who is trained for it.

```mermaid
flowchart LR
    A["Someone reports it<br>Maintenance"] --> B{"Is the technician<br>qualified?<br>Training"}
    B -->|Yes| C["Do the work<br>and issue parts"]
    B -->|No| D["Choose someone else<br>or train first"]
    D --> C
    C --> E["Complete it<br>with a repair note"]
    C -->|A part runs low| F["Draft for the buyer<br>Purchasing"]
```

1. **Maintenance:** choose **+ Work order**. Pick the machine, describe the problem, and set the priority, technician and due date.
2. If the order shows **Check training**, that technician doesn't hold the qualification. The app warns but doesn't stop you. Choose someone who does.
3. Under **Parts and labor**, choose **Issue part** for each part you use.
4. Set **Waiting** while you wait for parts.
5. Set **Complete** and write what you found and did. A finished order can't be changed.
6. If **Prepare purchasing review** appears, use it. It drafts a request. It orders nothing.

<img src="../docs/images/screens/maintenance-orders.webp" width="100%" alt="Work orders in Maintenance by priority and due date">

**Did someone nearly get hurt?** Also [report it](Report-an-Incident.md).
