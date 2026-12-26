// tool/web.mjs builds with a placeholder folder and swaps it for the real one when the page opens.
module.exports = ({ config }) => ({ ...config, experiments: { ...config.experiments, baseUrl: process.env.LAB_BASE ?? '' } });
