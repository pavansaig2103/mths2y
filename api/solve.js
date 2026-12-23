module.exports = async function solveHandler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ success: false, error: 'Use POST for the solve endpoint.' });
  try {
    const { solveProductionModel } = await import('../shared/mathEngine.mjs');
    const { departmentOrder, inputMatrix, demandVector } = req.body || {};
    return res.status(200).json({
      success: true,
      data: solveProductionModel(departmentOrder, inputMatrix, demandVector),
    });
  } catch (error) {
    const status = error.name === 'ModelInputError' ? 422 : 500;
    return res.status(status).json({
      success: false,
      error: status === 422 ? error.message : 'The mathematical solver failed unexpectedly.',
    });
  }
};
