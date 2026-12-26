// GET ?id=<Employee ID> (HR access code): the details used to pre-fill a contract. No CNIC, salary or bank details are returned.
const C = require('./lib/contract-common');

exports.handler = C.handle('contract-employee', async (event) => {
  if (event.httpMethod !== 'GET') return C.out(405, { error: 'Method not allowed' });
  C.requireAccess(event);
  const id = String((event.queryStringParameters || {}).id || '').trim();
  if (!id) throw C.bad('Missing employee ID.');
  const s = C.sheetsApi(), title = await C.tabTitle(s, 'Employees');
  if (!title) throw C.bad('The "Employees" tab was not found in the spreadsheet.', 500);
  const { headers, rows } = await C.readTab(s, title);
  const col = (...n) => C.findCol(headers, ...n), iId = col('Employee ID');
  const row = rows.find(r => iId !== -1 && C.norm(r[iId]) === C.norm(id));
  if (!row) throw C.bad(`No employee found with ID ${id}.`, 404);
  const g = i => (i === -1 || row[i] == null ? '' : String(row[i]).trim());
  const iJoin = col('Date of Joining');
  const contactEmail = g(col('Contact Email')), edlsEmail = g(col('EDLS Email'));
  const d = { id, name: g(col('Full Name')), address: g(col('Address')), department: g(col('Department')), designation: g(col('Designation')), enrollmentType: g(col('Enrollment Type')),
    joiningDate: iJoin === -1 ? '' : C.isoDate(row[iJoin]), email: C.validEmail(contactEmail) ? contactEmail : C.validEmail(edlsEmail) ? edlsEmail : '', jobTitle: '', campus: '' };

  // Campus and job title come from the employment history (the current job if there is one, otherwise the latest).
  const hTitle = await C.tabTitle(s, 'Employement History', 'Employment History');
  if (hTitle) {
    const h = await C.readTab(s, hTitle), hc = (...n) => C.findCol(h.headers, ...n), iE = hc('Employee_ID', 'Employee ID');
    const mine = h.rows.filter(r => iE !== -1 && C.norm(r[iE]) === C.norm(id));
    const iJ = hc('Joining_Date'), iL = hc('Leaving_Date'), iT = hc('Job_Title'), iC = hc('Campus');
    mine.sort((a, b) => (C.isoDate(b[iJ]) || '').localeCompare(C.isoDate(a[iJ]) || ''));
    const cur = mine.find(r => iL === -1 || !String(r[iL] == null ? '' : r[iL]).trim()) || mine[0];
    if (cur) { d.jobTitle = iT === -1 || cur[iT] == null ? '' : String(cur[iT]).trim(); d.campus = iC === -1 || cur[iC] == null ? '' : String(cur[iC]).trim(); }
  }
  return C.out(200, { employee: d });
});
