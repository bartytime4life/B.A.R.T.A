# How it works

The desk answers one question all day. Given what customers want, what you have and how long things take, what should happen this week?

![Demand becomes parts, supply, time and actions](img/how-it-works.svg)

## The five steps

1. **Demand.** Each week has a forecast and confirmed sales. The desk uses whichever is larger for products made to stock, so a sale never counts twice.
2. **Parts.** Every product is broken down through its bill of materials, including subassemblies. Parts shared by several products are added together.
3. **Supply.** Stock and orders already on the way are taken off. Safety stock is kept back.
4. **Time.** Work starts early enough to cover its lead time and only when its parts are there. If a week is full, the desk looks for room earlier, then later.
5. **Actions.** You get builds to start, orders to place, and a reason for anything that will be late.

### An example

A shop makes 60 kits that use two fasteners each and 30 larger kits that use three.

| Step | Fasteners |
| --- | ---: |
| Needed: 60 × 2 plus 30 × 3 | 210 |
| In stock | 40 |
| Arriving in time | 90 |
| **To order** | **80** |

The small kits take 10 minutes and the large ones 20, so the week needs 1,200 minutes. If it has 1,000, the desk can move ten large kits to the week before. Then it works out the parts again for the new dates.

## What happens when something changes

```mermaid
sequenceDiagram
    actor You
    participant Page as Desk page
    participant Server as Desk on your PC
    participant File as desk.sqlite
    You->>Page: Record a sale
    Page->>Server: Save, with the version it was based on
    alt Someone else saved first
        Server-->>Page: Desk changed. Refresh and retry.
    else Nothing changed since
        Server->>Server: Check the rules and plan again
        Server->>File: Save the desk and the change record
        Server-->>Page: New plan
        Server-->>Page: Tell other open pages
    end
```

A delivery that slips, a shipment that leaves or a new stock figure from Purchasing Manager takes the same path. You see the new plan without asking for it.

## Four ways to fulfil demand

| Strategy | Builds when | Good for |
| --- | --- | --- |
| Make to stock | The forecast says so | Standard goods customers expect to find on the shelf |
| Make to order | A sale is confirmed | Expensive or slow-moving products |
| Assemble to order | A sale is confirmed, from parts prepared to the forecast | Many variants of shared parts |
| Engineer to order | You approve the design | Custom work |

Each product has its own strategy, so one desk can mix them.

## What it does not do

- It does not promise the best possible schedule. It uses clear rules that find a good one quickly.
- It does not send orders to suppliers, take payments or post to your accounts.
- It never moves the current week or a locked order on its own.
- It is a tool for one computer, not a website. Other computers cannot open it.

## What runs on your PC

```mermaid
flowchart LR
    Browser["Your browser<br>127.0.0.1:4387"] <--> Server["Desk server<br>Node.js"]
    Server <--> DB[("desk.sqlite<br>all your records")]
    Server --> Backups[("Backups<br>hourly if changed")]
    Monitor["Background monitor<br>and tray icon"] <--> Server
    Server <-. "optional" .-> Feeds["DHL, Google Sheets,<br>shared drive files"]
    Server <-. "optional" .-> Share["Shared data folder<br>for the other apps"]
```

The server only answers this computer. The desk uses no outside packages. It connects to the internet for setup and updates, and for the tracking and drive checks you turn on.

Read on: [Scheduling](scheduling.md) has every rule in detail, and [Connect your apps](connect-apps.md) explains the shared files.
