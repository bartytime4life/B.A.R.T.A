# What Payroll does not do

Read this before you rely on it.

## Money and forms

- It does not move money. You pay people and agencies yourself, or your service does.
- It does not file Forms 941, 940, W-2 or W-4, new-hire reports or state returns. It gives you figures to check.
- It does not store Social Security or bank account numbers.
- It does not send pay stubs to employees. Print them, or save them as PDF.

## Taxes

- Federal tables cover paydays in **2026 and 2027** only. Payroll refuses other years.
- There are no state or local tax tables. You enter a percent, a fixed amount or none for each person. If your state uses brackets, this needs care or a payroll service.
- The federal unemployment rate is one setting. In a state with a federal credit reduction, the true rate is higher and you have to enter it.
- Forms W-4 from before 2020 are not supported.
- People who are exempt from Social Security and Medicare, nonresident aliens, tips, household and farm workers are not supported.
- A bonus over $1 million is refused.

## Pay rules

- It knows hourly employees who get overtime and salaried employees who don't. It does not decide who qualifies as exempt.
- Overtime is federal: over 40 hours in a workweek, at 1.5 times. For daily overtime, double time or other state rules, enter state overtime by hand. Double time itself is not supported.
- Time off balances follow the plan you enter. It does not check them against state sick leave laws, pay out unused hours or clear them at year end. Enter a new plan for that.
- It does not calculate garnishment limits or check state minimum wages.
- Contractors and Form 1099 are not covered.

## Testing

- The tests cover the calculations, time off balances, approvals, sign-in, imports, exports and the Workflow connection.
- Nobody has paid real employees from it, and no tax professional has reviewed it.
- No file has been tried in a real service or accounting account. See [Work with other systems](compatibility.md).

## Job cost reviews

Only owners can review costs on approved or paid in-house payrolls. Select Review job costs in Files. Divide each component across jobs using the original units, hundredths of an hour for time lines or cents for amounts without hours. A row needs job, department, center, direct or indirect classification and an evidence code. For example, divide 4,000 hundredths between two rows with 2,500 and 1,500 units. Give each row the same original component key. Use an approved time record or expense reference. The reviewer must verify these codes outside Payroll.

Check the preview, enter a reason and save. Time-based expenses are divided in integer cents by largest remainder, breaking ties in lexical destination order. Employer taxes and reimbursements are assigned explicitly by cents. Never distribute withholding or take-home pay as extra cost. Earlier versions remain in the private database. An approved reversal offsets the latest version in the original review. No change is made to approved pay or Ledger. External service registers and unverified job mappings are outside this review.
