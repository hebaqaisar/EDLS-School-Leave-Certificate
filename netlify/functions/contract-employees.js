// GET (HR access code): the employee list for the search box. Names, IDs, department and designation only.
const C = require('./lib/contract-common');

exports.handler = C.handle('contract-employees', async (event) => {
  if (event.httpMethod !== 'GET') return C.out(405, { error: 'Method not allowed' });
  C.requireAccess(event);
  const s = C.sheetsApi(), title = await C.tabTitle(s, 'Employees');
  if (!title) throw C.bad('The "Employees" tab was not found in the spreadsheet. Check EMPLOYEE_SHEET_ID and that the sheet is shared with the service account.', 500);
  const { headers, rows } = await C.readTab(s, title);
  const iId = C.findCol(headers, 'Employee ID'), iName = C.findCol(headers, 'Full Name'), iDept = C.findCol(headers, 'Department'),
    iDes = C.findCol(headers, 'Designation'), iAct = C.findCol(headers, 'Active');
  if (iId === -1 || iName === -1) throw C.bad('Could not find the "Employee ID" and "Full Name" columns in the Employees tab.', 500);
  const g = (row, i) => (i === -1 || row[i] == null ? '' : String(row[i]).trim());
  const employees = rows.filter(r => g(r, iId) && g(r, iName)).map(r => ({
    id: g(r, iId), name: g(r, iName), department: g(r, iDept), designation: g(r, iDes), active: iAct === -1 ? true : C.isActive(r[iAct]) }));
  return C.out(200, { employees });
});
