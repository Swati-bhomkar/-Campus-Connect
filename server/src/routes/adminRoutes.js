import express from "express";
import {
  getAdminDashboard,
  getMonthlyReferralAnalytics,
  getTopAlumni,
} from "../controllers/adminController.js";
import { authenticateToken, requireAdmin } from "../middleware/auth.js";

const router = express.Router();

router.use(authenticateToken);
router.use(requireAdmin);

// GET /api/admin/dashboard - Dashboard overview stats, chart data, and leaderboard
router.get("/dashboard", getAdminDashboard);

// GET /api/admin/analytics/referrals - Last 6 months referral analytics
router.get("/analytics/referrals", getMonthlyReferralAnalytics);

// GET /api/admin/top-alumni - Top 5 alumni by successful referrals and reputation
router.get("/top-alumni", getTopAlumni);

export default router;
