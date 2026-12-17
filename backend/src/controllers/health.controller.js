/**
 * Health check handler for verifying API availability.
 */
export function getHealth(_req, res) {
  res.status(200).json({
    success: true,
    message: 'CloudVault API is running',
  });
}
