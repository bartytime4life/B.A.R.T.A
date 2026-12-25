# Hours and register files

Save the spreadsheet as CSV with headings in the first row. Capital letters and column order don't matter. Payroll refuses the whole file if one row is wrong, and names the line.

## Hours

| Column | Needed | Notes |
| --- | --- | --- |
| Employee number, or Employee name | Yes | The number wins if both are there |
| Date | Yes | `2026-12-14` or `12/14/2026`. A day, or any day in the week |
| Hours | Yes | All hours worked, overtime included |
| Overtime | No | Only for overtime your state or policy sets. Hours over 40 are found without it |
| Type | No | Regular, PTO, Sick or Holiday. Empty means Regular |

```
Employee number,Date,Hours,Type
1001,2026-12-14,8,Regular
1001,2026-12-15,8,PTO
```

If the column is called **Regular hours**, Payroll adds the overtime column to it. Rows for the same week add up. The weeks in the file replace all the weeks entered before for that person. Bonuses and other entries stay.

A **Type** column covers time off completely, so a corrected file also clears time off that is no longer in it. For somebody on a salary, only the days off count.

A time clock only needs to produce these columns.

### From Employee Portal

1. In Employee Portal, employees fill in **Time sheets** each week and someone else approves them.
2. A handler chooses **File for Payroll**, enters the first and last day of the payroll's period, and downloads the file. It holds approved weeks only, and the portal names anyone still waiting.
3. In Payroll, open the draft and choose **Import hours**.

Use the same employee numbers in both apps, or leave them out and use the same names. The week has to start on the same day in both.

## A service's payroll register

| Column | Needed |
| --- | --- |
| Employee number, or Employee name | Yes |
| Gross pay, Net pay | Yes |
| Federal income tax, Social Security, Medicare, Additional Medicare, State income tax | No, but amounts that are missing can't be compared |
| Employer taxes | No |

Service reports differ, so you may need to rename columns first.
