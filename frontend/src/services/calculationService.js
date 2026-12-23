export async function postCalculation(endpoint, payload) {
  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch (error) {
    throw new Error(`Mathematical API request failed: ${error.message}`);
  }
  let body;
  try { body = await response.json(); }
  catch (error) { throw new Error(`Mathematical API returned an invalid response: ${error.message}`); }
  if (!response.ok || body.success !== true) throw new Error(body.error || `Mathematical API request failed (${response.status}).`);
  return body.data;
}
