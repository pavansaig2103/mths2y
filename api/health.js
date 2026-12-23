module.exports = function healthHandler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ success: false, error: 'Use GET for the health endpoint.' });
  return res.status(200).json({ success: true, data: { service: 'vercel-functions', status: 'ok' } });
};
