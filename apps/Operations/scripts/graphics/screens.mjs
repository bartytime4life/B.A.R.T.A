// Product screens for the guides. Every one opens the built-in sample, and the
// app labels it "Sample data" in the header or the panel.
const tab = name => page => page.getByRole('link', { name, exact: true }).click();
const row = (page, text) => page.locator('#list .row').filter({ hasText: text }).first().click();
const inside = page => page.getByRole('dialog');

export const screens = [
  { name: 'screen-overview', size: [1120, 1010], open: async () => {} },
  { name: 'screen-finding', size: [980, 850], open: page => row(page, 'Bill needs a three-way review') },
  { name: 'screen-orders', size: [1120, 860], open: tab('Orders') },
  { name: 'screen-order', size: [980, 1125], open: async page => {
    await tab('Orders')(page);
    await row(page, 'PO-4002');
  } },
  { name: 'screen-history', size: [980, 1030], open: async page => {
    await tab('Records')(page);
    await page.getByLabel('Search records').fill('MR-1002');
    await row(page, 'MR-1002');
    await inside(page).getByText(/Revision 1/).click();
  } },
  { name: 'screen-outbound', size: [1120, 760], open: tab('Outbound') },
  { name: 'screen-sale', size: [980, 850], open: async page => {
    await tab('Outbound')(page);
    await row(page, 'DS-2002');
  } },
  { name: 'screen-sales-order', size: [980, 1130], open: async page => {
    await tab('Outbound')(page);
    await page.getByLabel('Search dispatch').fill('SO-1002');
    await row(page, 'DS-2002');
    await inside(page).getByRole('button', { name: 'SO-1002' }).click();
  } },
  { name: 'screen-returns', size: [1120, 610], open: tab('Returns') },
  { name: 'screen-payment', size: [980, 1000], open: async page => {
    await tab('Records')(page);
    await page.getByLabel('Search records').fill('VI-7001');
    await row(page, 'VI-7001');
  } },
  { name: 'screen-records', size: [1120, 760], open: tab('Records') },
  { name: 'screen-checks', size: [1120, 900], open: tab('Checks & feeds') },
  { name: 'screen-export', size: [980, 620], open: page => page.getByRole('button', { name: 'Export review' }).click() },
  { name: 'screen-help', size: [1120, 900], path: '/help', ready: '.steps', open: async () => {} }
];
