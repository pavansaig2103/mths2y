module.exports = async function optimiseHandler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ success: false, error: 'Use POST for the optimisation endpoint.' });
  try {
    const { optimiseProductionModel } = await import('../shared/mathEngine.mjs');
    const result = optimiseProductionModel(req.body || {});
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    const status = error.name === 'ModelInputError' ? 422 : 500;
    return res.status(status).json({
      success: false,
      error: status === 422 ? error.message : 'The optimisation engine failed unexpectedly.',
    });
  }
};
