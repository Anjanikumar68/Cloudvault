import { getDashboardStatsForUser } from '../services/dashboard.service.js';

/**
 * GET /api/dashboard/stats
 */
export async function getDashboardStats(req, res, next) {
  try {
    const stats = await getDashboardStatsForUser(req.user.id);

    return res.status(200).json({
      success: true,
      message: 'Dashboard statistics retrieved successfully',
      data: stats,
    });
  } catch (error) {
    return next(error);
  }
}
