# UPS and FedEx labels

If you ship with UPS WorldShip or FedEx Ship Manager, you don't have to type addresses into it. This app hands over each packed shipment, and brings the tracking number back. It's optional, and off until you turn it on.

![Labels in four steps. You pack a shipment and choose Label with UPS WorldShip or FedEx Ship Manager, which writes ToShip.csv. Their program reads the address and prints the label. It writes the tracking number to Shipped.csv. The number then shows here, as a link to the carrier.](images/carrier-labels.png)

Labels, prices, pickups and your carrier account stay in the carrier's own program. This app keeps no carrier password and doesn't contact UPS or FedEx.

> [!IMPORTANT]
> **We haven't tried this with the real programs yet.** The steps follow the makers' help pages and other vendors' guides, and the files were tested with samples. Menu names can differ between versions. Make one test label and void it before you rely on this.

- [What you need](#what-you-need)
- [Set it up once](#1-turn-it-on)
- [Make a label](#make-a-label)
- [Change your mind](#change-your-mind)
- [If something is wrong](#if-something-is-wrong)
- [What's in the files](#whats-in-the-files)

## What you need

- UPS WorldShip or FedEx Ship Manager on **the same Windows PC** as this app, with your account set up in it.
- An Admin login here.
- About half an hour, once.

It works for addresses in the United States. For other countries, make the label in the carrier's program and type the tracking number in here.

## 1. Turn it on

Open **Settings → Carrier software**, tick the program and choose **Save**. The page then shows its folder. You'll need it in the next step.

![Carrier software in Settings, with UPS WorldShip ticked and its folder, C:\BusinessData\shipping\ups.](images/screen-carriers.png)

The folder now holds three files. Leave their names and first lines as they are.

| File | What it's for |
| --- | --- |
| `ToShip.csv` | Shipments waiting for a label. This app writes it, and the carrier's program only reads it |
| `Shipped.csv` | One row for each label. The carrier's program adds them |
| `schema.ini` | Tells Windows how to read the other two, so that ZIP codes keep their zeros |

## 2. Let Windows read the folder

Both programs reach the files through a Windows **data source**.

1. Press **Windows key + R** and run `C:\Windows\SysWOW64\odbcad32.exe`. That's the 32-bit version, which these programs normally need.
2. Under **User DSN**, choose **Add → Microsoft Text Driver**.
3. Name it `ShippingUPS` or `ShippingFedEx`.
4. Clear **Use Current Directory**, select the folder from step 1, and save. Don't use **Define Format**, because it rewrites `schema.ini`.

## 3. Connect UPS WorldShip

1. Under **Import-Export**, create a map that imports shipments from the ODBC source `ShippingUPS`. Use the table `ToShip.csv` and connect:

   | From `ToShip.csv` | To WorldShip |
   | --- | --- |
   | `ShipmentID` | Reference 1. Also choose it as the **primary key for import** |
   | `Company`, `Contact`, `Phone` | Company or Name, Attention, Telephone |
   | `Address1`, `Address2` | Address 1, Address 2 |
   | `City`, `State`, `PostalCode`, `Country` | City, State, Postal Code, Country |
   | `OrderReference` | Reference 2 |

2. Create a second map that exports shipments to the same source. Use the table `Shipped.csv` and connect Reference 1 to `ShipmentID`, Tracking Number to `TrackingNumber`, and Void Indicator to `Voided`.
3. In your WorldShip profile, set Reference 1 to be used on all packages.
4. Turn on **Automatic Export After Processing Shipment** with the export map.
5. Turn on **Keyed Import** with the import map when you start shipping.

## 3. Or connect FedEx Ship Manager

1. Choose **Integration → FedEx Integration Assistant**, create a profile, and choose **Both Import and Export**.
2. For the import, choose ODBC and `ShippingFedEx`, and **After I enter a lookup value**. Use the table `ToShip.csv` and match:

   | FedEx field | From `ToShip.csv` |
   | --- | --- |
   | Customer Reference | `ShipmentID`. Also choose it under **Select Index** |
   | Company, Contact Name, Phone | `Company`, `Contact`, `Phone` |
   | Address 1, Address 2 | `Address1`, `Address2` |
   | City, State/Province, Postal Code, Country | `City`, `State`, `PostalCode`, `Country` |
   | P.O. Number | `OrderReference` |

3. For the export, choose the same source, **Each time a shipment is completed**, and **Insert a new record**. Also tick exporting deleted packages, with the flag `Y`.
4. Use the table `Shipped.csv` and match Customer Reference to `ShipmentID`, Tracking Number to `TrackingNumber`, and Delete Indicator to `Voided`.
5. Save the profile, and choose it under **Integration** when you start shipping.

## Make a label

1. In **To ship**, choose **Ship**. Tick **Packed, but not picked up yet** and save.
2. On the shipment, choose **Label with UPS WorldShip** or **Label with FedEx Ship Manager**. Check the address and send it.
3. In the carrier's program, type the shipment's number, such as `SH-0001`. The address fills itself in. Weigh the box, choose the service and print.
4. The tracking number shows on the shipment here within about 20 seconds.
5. When the driver has it, choose **Mark as shipped**. Until then the goods stay in stock.

If a shipment has several boxes, it lists every tracking number that fits in 100 characters. A number you typed yourself is never replaced.

## Change your mind

**The address was wrong.** Choose **Change address** on the shipment, correct it and send it again. Then void the first label and print a new one.

**You voided the label in the carrier's program.** Its number disappears here by itself.

**You want another carrier, or no label.** Choose **Don't use UPS WorldShip**, or the FedEx one, on the shipment. It takes the address back out of the file, removes the number that came from the program, and lets you choose again. This works even when the desk is closed, or an Admin has turned that carrier off. Void the unused label in the carrier's program too, or you may be charged for it.

**You cancelled the shipment.** Void its label as well.

This app looks at the sale when you send the address, and again at pickup. If the sale changed in between, the old address may still be in the carrier's file, so take it back out with the same button. If the label changed while your pickup form was open, you're asked to reload and compare the number with the box.

## If something is wrong

| What you see | What to check |
| --- | --- |
| The carrier's program doesn't find the number | Is the shipment still packed, and was it sent to that program? Does the data source point to the folder under **Settings**? |
| The tracking number doesn't come back | Open `Shipped.csv` in Notepad. If the row is missing, check the export in the carrier's program. Meanwhile, type the number under **Mark as shipped** |
| **Can't exchange files with …** | The message gives the reason, often that another program has the file open. The app tries again every few seconds, and shipping works without it |
| **its first line must name the columns ShipmentID, TrackingNumber, Voided** | The file was changed, for example by Excel. Close the carrier's program and delete `Shipped.csv`. The app makes a new one |

## What's in the files

`ToShip.csv` holds the names, addresses and phone numbers of shipments waiting for a label. A shipment is taken out once it has left and its tracking number is known. Turning the carrier off takes all of them out.

`Shipped.csv` holds only numbers. It grows with every label, and this app never shortens it. To start it again, close the carrier's program and delete the file.

## Sources

- [WorldShip: keyed import](https://www.ups.com/worldshiphelp/WSA/ENU/AppHelp/mergedProjects/CORE/CONNECT/Keyed_Import.htm)
- [WorldShip: automatic export after processing shipments](https://www.ups.com/worldshiphelp/WSA/ENU/AppHelp/mergedProjects/IMPEXP/SCREENS/Automatic_Export_After_Processing_Shipments_Information.htm)
- [Acctivate: connecting UPS WorldShip](https://docs.acctivate.com/docs/IntegrationUPS.html) and [FedEx Ship Manager](https://docs.acctivate.com/docs/IntegrationFedEx.html)
- [Microsoft: schema.ini](https://learn.microsoft.com/en-us/sql/odbc/microsoft/schema-ini-file-text-file-driver?view=sql-server-2017)
