// The two EDLS employment contracts: their fields and their wording. One file, used by the pages (to draw the contract)
// and by the Netlify functions (to know which fields exist and which are required).
//
// Text markup:  **bold**   {fieldName}   [brand]  (EDvantage in the EDLS colours)
// Block types:  {p}  {ul: [ 'item' | {t:'item', sub:[...]} ]}  {rows: [[label, field], ...]}  {sig: true}
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CONTRACTS = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  const facilitator = {
    label: 'Facilitator',
    title: 'Facilitator Employment Contract',
    employeeLabel: 'Facilitator',
    fields: {
      contractDate: { label: 'Contract date', type: 'date', required: true },
      name:         { label: 'Employee name', required: true },
      address:      { label: 'Address', required: true, employeeCanEdit: true },
      campus:       { label: 'Campus / Center', required: true },
      appointedAs:  { label: 'Appointed as', required: true },
      startDate:    { label: 'Start date', type: 'date', required: true },
      trainingSalary:     { label: 'Salary during training (PKR)', type: 'amount', required: true, default: '5,000' },
      firstTwoSalary:     { label: 'Salary for the first two months (PKR)', type: 'amount', required: true, default: '10,000' },
      afterProbationSalary: { label: 'Salary after probation (PKR)', type: 'amount', required: true, default: '11,000' }
    },
    intro: 'This Employment Contract is made on {contractDate}.',
    sections: [
      { h: '1. Parties', blocks: [
        { p: 'Employer: [brand] (EDLS)' },
        { p: 'Employee (Facilitator):' },
        { rows: [['Name', 'name'], ['Address', 'address'], ['Campus / Center', 'campus']] } ] },
      { h: '2. Appointment', blocks: [
        { p: 'EDLS hereby appoints the above-named individual as {appointedAs}. The Facilitator agrees to perform all academic and related duties with honesty, dedication, and professionalism in line with EDLS standards.' } ] },
      { h: '3. Nature of Employment', blocks: [
        { p: 'This is a full-time position effective from **{startDate}** and will continue unless terminated according to this agreement.' } ] },
      { h: '4. Working Hours', blocks: [
        { p: 'The official working hours shall be from 07:45 AM to 02:00 PM. The Facilitator is expected to remain punctual and attend classes, meetings, trainings, and academic activities as assigned.' } ] },
      { h: '5. Duties & Responsibilities', blocks: [
        { p: 'The Facilitator shall:' },
        { ul: ['Deliver lessons according to EDLS academic guidelines', 'Prepare lesson plans and teaching materials', 'Maintain discipline and a positive learning environment',
               'Participate in trainings, meetings, and evaluations', 'Follow all EDLS policies, SOPs, and instructions'] } ] },
      { h: '6. Compensation & Salary Structure', blocks: [
        { p: '**a) Salary During Training Period:**' },
        { p: 'During training the salary will be **{trainingSalary} PKR** as decided by EDLS management.' },
        { p: 'b) **Salary During First Two Months**:' },
        { p: 'Salary for the initial two (2) months will be **{firstTwoSalary} PKR**.' },
        { p: '**c) Salary After Completion of Probation**:' },
        { p: 'Upon successful completion of probation, salary will be **{afterProbationSalary} PKR** as per management decision.' } ] },
      { h: '7. Code of Conduct', blocks: [
        { p: 'The employee agrees to:' },
        { ul: ['Follow all organizational policies, rules, and procedures.', 'Maintain professional behavior at all times.',
               'Use respectful communication with colleagues and supervisors.', 'Complete assigned work within deadlines.'] } ] },
      { h: '8. Use of Technology & Equipment', blocks: [
        { ul: ['All laptops, mobile devices, and other technology provided or used for work must be used responsibly.',
               '**Strict action will be taken in case of misuse of any technology or equipment**, including salary deduction or termination.'] } ] },
      { h: '9. Attendance, Absence & Late Policy', blocks: [
        { ul: ['Regular attendance is mandatory.'] },
        { p: 'In **case of late arrival:**' },
        { p: '**First instance (month 1):** Written warning after 3 late arrivals.' },
        { p: '**Next Month:** One-third of a day’s salary will be deducted if more than 3 lates.' },
        { ul: ['**Absence Policy:** A deduction of **1/3 day salary** will be applied for each day of absence without approved leave'] } ] },
      { h: '10. Salary & Deductions', blocks: [
        { ul: ['The Employee will receive a monthly salary of Rs.5,000',
               { t: 'Salary will be subject to deductions in case of:', sub: ['Late arrivals (as per policy)', 'Absenteeism (as per above policy)', 'Misuse or damage of technology or equipment'] },
               '**Technology Misuse Clause:** Any misuse or damage of laptops, mobile devices, or other technology items will result in **salary deduction equivalent to the repair or replacement cost of the item**, as determined by management.'] } ] },
      { h: '11. Leave Policy', blocks: [
        { ul: ['Leaves must be approved in advance by the line manager.', 'Unauthorized leaves may result in salary deductions or disciplinary action.'] } ] },
      { h: '12. Working Policies & Acknowledgement', blocks: [
        { p: 'All working policies, SOPs, rules, and codes of conduct have been clearly explained and shared with the Facilitator. By signing this contract, the Facilitator agrees to comply with all current and future EDLS policies.' } ] },
      { h: '13. Confidentiality', blocks: [
        { p: 'The Facilitator shall not disclose any confidential information related to students, staff, academic content, or EDLS operations during or after employment.' } ] },
      { h: '14. Resignation & Termination', blocks: [
        { p: 'The Facilitator will be on probation for a period of three months. Performance, punctuality, and conduct will be evaluated during this period. EDLS reserves the right to terminate employment without prior notice if performance is unsatisfactory.' },
        { p: 'In case of resignation, the Facilitator must provide a written notice of three (3) months in advance. Failure to comply may result in salary adjustment or withholding of experience or relieving letters.' } ] },
      { h: '15. EDLS Property', blocks: [
        { p: 'All teaching materials, documents, records, and resources provided by EDLS remain the property of EDLS and must be returned upon termination.' } ] },
      { h: '16. Governing Law', blocks: [
        { p: 'This contract shall be governed and interpreted under the laws of the Islamic Republic of Pakistan.' } ] },
      { h: '17. Acceptance', blocks: [
        { p: 'By signing below, both parties confirm that they have read, understood, and agreed to all terms and conditions of this contract.' },
        { sig: true } ] }
    ]
  };

  const central = {
    label: 'Central Team / Administrator',
    title: 'Central Team Employment Contract',
    employeeLabel: 'Employee',
    fields: {
      contractDate: { label: 'Contract date', type: 'date', required: true },
      name:         { label: 'Employee name', required: true },
      designation:  { label: 'Designation', required: true },
      lineManager:  { label: 'Line manager', required: true },
      startDate:    { label: 'Start date', type: 'date', required: true },
      probation:    { label: 'Probation period', required: true, default: 'three (3) months' }
    },
    intro: 'This Employment Contract is made on **{contractDate}**',
    sections: [
      { h: '1. Parties', blocks: [
        { p: '**Employer:** [brand]' },
        { p: '**Employee (Central Team Member – Online):**' },
        { rows: [['Name', 'name'], ['Designation', 'designation'], ['Line Manager', 'lineManager']] } ] },
      { h: '2. Appointment', blocks: [
        { p: 'EDLS hereby appoints the above-named individual as a **Central Team Member (Online)**. The Employee agrees to perform assigned duties with responsibility, professionalism, and commitment in alignment with EDLS goals and values.' } ] },
      { h: '3. Nature of Employment', blocks: [
        { p: 'This position is **remote**, **full-time or contract-based**, effective from **{startDate}**, and shall continue unless terminated in accordance with this agreement.' } ] },
      { h: '4. Working Mode & Availability', blocks: [
        { p: 'The Employee will work remotely and is required to:' },
        { ul: ['Remain available during mutually agreed working hours', 'Attend online meetings, trainings, and reviews', 'Complete assigned tasks within given deadlines',
               'Maintain regular communication with the reporting authority'] } ] },
      { h: '5. Duties & Responsibilities', blocks: [
        { p: 'The Employee shall:' },
        { ul: ['Perform assigned academic, administrative, coordination, HR, IT, or support tasks', 'Maintain accuracy, accountability, and timely task completion',
               'Use EDLS systems and tools responsibly', 'Follow instructions issued by management', 'Comply with all EDLS policies and SOPs'] } ] },
      { h: '6. Probation Period', blocks: [
        { p: 'The Employee will be on **probation for {probation}**. During this period, performance and commitment will be evaluated. EDLS reserves the right to terminate employment without prior notice if performance is found unsatisfactory.' } ] },
      { h: '7. Compensation & Salary Structure', blocks: [
        { p: 'a) **Salary During 3 months probation:**' },
        { p: 'Salary during the initial months will be paid as per the agreed.' },
        { p: 'b) **Salary After Probation:**' },
        { p: 'Upon successful completion of probation, salary may be confirmed, revised, or continued as per management evaluation.' } ] },
      { h: '8. Leave & Availability Policy', blocks: [
        { p: 'Any leave or unavailability must be informed and approved in advance. Uninformed absence or unavailability may result in salary deduction or disciplinary action.' } ] },
      { h: '9. Working Policies & Acknowledgement', blocks: [
        { p: 'All EDLS working policies, SOPs, reporting structures, and codes of conduct have been clearly explained and shared with the Employee. By signing this contract, the Employee agrees to follow all current and future EDLS policies.' } ] },
      { h: '10. Confidentiality & Data Protection', blocks: [
        { p: 'The Employee shall not disclose, misuse, or share any confidential information, data, documents, credentials, or internal communication related to EDLS during or after employment.' } ] },
      { h: '11. Code of Conduct', blocks: [
        { p: 'The Employee must maintain respectful, ethical, and professional behavior in all online communications and official interactions representing EDLS.' } ] },
      { h: '12. Resignation & Notice Period', blocks: [
        { p: 'In case of resignation, the Employee must provide a **written notice of two months** in advance. Failure to serve the notice period may result in salary adjustment or withholding of experience or relieving letters.' } ] },
      { h: '13. Termination by EDLS', blocks: [
        { p: 'EDLS reserves the right to terminate employment with or without notice in cases of:' },
        { ul: ['Misconduct', 'Policy violation', 'Breach of confidentiality', 'Poor performance', 'Failure to meet assigned responsibilities'] } ] },
      { h: '14. EDLS Property & Digital Access', blocks: [
        { p: 'All documents, data, systems, login credentials, and digital access provided by EDLS remain the property of EDLS and must be returned or revoked upon resignation or termination.' } ] },
      { h: '15. Governing Law', blocks: [
        { p: 'This contract shall be governed and interpreted under the laws of the **Islamic Republic of Pakistan**.' } ] },
      { h: '16. Acceptance', blocks: [
        { p: 'By signing below, both parties confirm that they have read, understood, and agreed to all terms and conditions of this contract.' },
        { sig: true } ] }
    ]
  };

  return { facilitator, central };
});
