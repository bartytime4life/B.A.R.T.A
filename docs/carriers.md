# UPS WorldShip and FedEx Ship Manager

This is optional. Shipping & Receiving can hand packed shipments to either program and bring the tracking numbers back. Labels, prices, pickups and your carrier account stay in the carrier's own program. This app keeps no carrier password and connects to nothing on the internet.

You need UPS WorldShip or FedEx Ship Manager installed on the same Windows computer, with your account set up in it. It works for addresses in the United States. Send other packages from the carrier's program and type the tracking number in here.

**Not tried with the real programs yet.** The steps follow the makers' help pages and other vendors' guides, and the file exchange was tested with sample files. Menu names can differ between versions. Make one test label and void it before relying on this.

## Turn it on

1. As an Admin, open **Settings → Carrier software**, tick the program and save. The page shows its folder, for example `C:\SiteData\shipping\ups`.
2. The folder now holds three files. Leave their names and first lines as they are.

| File | What it holds |
| --- | --- |
| `ToShip.csv` | Shipments waiting for a label. This app writes it. Only read it |
| `Shipped.csv` | One row for each label. The carrier's program adds them |
| `schema.ini` | Tells Windows how to read the other two, so ZIP codes keep their zeros |

3. Make a data source for the folder. Run `C:\Windows\SysWOW64\odbcad32.exe`, the 32-bit version, because these programs normally need it. Under **User DSN**, choose **Add → Microsoft Text Driver**. Name it `ShippingUPS` or `ShippingFedEx`, clear **Use Current Directory**, select the folder and save. Don't use **Define Format**, which rewrites `schema.ini`.

## Connect UPS WorldShip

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

## Connect FedEx Ship Manager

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

1. In **To ship**, choose **Ship**, tick **Packed, but not picked up yet** and save.
2. On the shipment, choose **Label with UPS WorldShip** or **Label with FedEx Ship Manager**. Check the address and send it.
3. In the carrier's program, type the shipment's number, such as `SH-0001`. Weigh it, choose the service and print.
4. The tracking number shows on the shipment here within about 20 seconds. Choose **Mark as shipped** once the carrier has picked it up. Until then the goods stay in stock.

For several packages, the shipment lists every tracking number that fits in 100 characters. A label voided in the carrier's program is removed here. A tracking number you type yourself is never replaced.

Shipping checks the sale when you send or change the address and again at pickup. If the sale changes after you send it, the old address may still be in the carrier's file. Choose **Don't use** on the shipment to withdraw the address. You can do this even when the desk is offline.

To switch carriers, choose **Don't use** on the shipment first. This removes the imported tracking number and unlocks the carrier field, even if an Admin has turned off the carrier. Void any unused label in the carrier's program too, including after a cancellation. If the carrier or label changed while you had the pickup form open, reload and verify the number before marking the package shipped.

## If something is wrong

- **The number isn't found in the carrier's program.** Check that the shipment is still packed and was sent to that program.
- **The tracking number doesn't come back.** Open `Shipped.csv` in Notepad. If the row is missing, check the export map. You can always type the number under **Mark as shipped**.
- **To ship and Shipments say files can't be exchanged.** The message gives the reason. The app tries again every few seconds, and shipping works without it.

`ToShip.csv` holds names, addresses and phone numbers of shipments that haven't left. `Shipped.csv` holds only numbers. This app never shortens it. To start it again, close the carrier's program and delete the file, and the app makes a new one.

## Sources

- [WorldShip: keyed import](https://www.ups.com/worldshiphelp/WSA/ENU/AppHelp/mergedProjects/CORE/CONNECT/Keyed_Import.htm)
- [WorldShip: automatic export after processing shipments](https://www.ups.com/worldshiphelp/WSA/ENU/AppHelp/mergedProjects/IMPEXP/SCREENS/Automatic_Export_After_Processing_Shipments_Information.htm)
- [Acctivate: connecting UPS WorldShip](https://docs.acctivate.com/docs/IntegrationUPS.html) and [FedEx Ship Manager](https://docs.acctivate.com/docs/IntegrationFedEx.html)
- [Microsoft: schema.ini](https://learn.microsoft.com/en-us/sql/odbc/microsoft/schema-ini-file-text-file-driver?view=sql-server-2017)
