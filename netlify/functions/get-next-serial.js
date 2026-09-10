const { google } = require('googleapis');

// Required env vars:
//   GOOGLE_SERVICE_ACCOUNT_EMAIL
//   GOOGLE_PRIVATE_KEY_B64
//   SERIAL_SHEET_ID     - spreadsheet holding the counter
//   SERIAL_SHEET_TAB    - defaults to "SerialCounter"
//
// The counter lives in cell A1 of that tab, holding the NEXT number to
// issue (a plain integer, e.g. 112 — not "TC-112"). One-time setup: create
// the tab and put 112 in cell A1 before the first certificate is ever
// generated.
//
// Each call reads the current value, returns it formatted as "TC-<n>",
// then writes value+1 back so the next call gets the next number. This
// isn't fully race-proof under simultaneous use from two people at the
// exact same moment, but for a single-admin, low-frequency workflow like
// certificate issuance that's an acceptable tradeoff.

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  try {
    const auth = new google.auth.JWT(
      process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      null,
      Buffer.from(process.env.GOOGLE_PRIVATE_KEY_B64 || '', 'base64').toString('utf8'),
      ['https://www.googleapis.com/auth/spreadsheets']
    );

    const sheets = google.sheets({ version: 'v4', auth });
    const tab = process.env.SERIAL_SHEET_TAB || 'SerialCounter';

    const existing = await sheets.spreadsheets.values.get({
      spreadsheetId: process.env.SERIAL_SHEET_ID,
      range: `${tab}!A1`
    });

    const raw = existing.data.values && existing.data.values[0] && existing.data.values[0][0];
    const current = parseInt(raw, 10);

    if (!raw || isNaN(current)) {
      return {
        statusCode: 500,
        body: JSON.stringify({ error: `Cell A1 in "${tab}" must contain a starting number (e.g. 112) before the first certificate is generated.` })
      };
    }

    await sheets.spreadsheets.values.update({
      spreadsheetId: process.env.SERIAL_SHEET_ID,
      range: `${tab}!A1`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [[current + 1]] }
    });

    return {
      statusCode: 200,
      body: JSON.stringify({ serial: `TC-${current}` })
    };
  } catch (err) {
    console.error('get-next-serial failed:', err);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: 'Could not get next serial number. Please try again.' })
    };
  }
};