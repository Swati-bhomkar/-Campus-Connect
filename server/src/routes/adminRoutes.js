import express from "express";
import {
  getAdminDashboard,
  getAdminAnalytics,
  getCompanyDistribution,
  getMonthlyReferralAnalytics,
  getSkillGapAnalytics,
  getTopAlumni,
} from "../controllers/adminController.js";
import { updateAdminPostFlag } from "../controllers/postController.js";
import { getAdminSettings, updateAdminSettings } from "../controllers/settingsController.js";
import { authenticateToken, requireAdmin } from "../middleware/auth.js";

const router = express.Router();

router.use(authenticateToken);
router.use(requireAdmin);

// GET /api/admin/dashboard - Dashboard overview stats, chart data, and leaderboard
router.get("/dashboard", getAdminDashboard);

// PATCH /api/admin/posts/:postId/flag - Flag a post and notify its owner
router.patch("/posts/:postId/flag", updateAdminPostFlag);

// GET/PUT /api/admin/settings - Platform settings
router.get("/settings", getAdminSettings);
router.put("/settings", updateAdminSettings);

// GET /api/admin/analytics - All analytics page datasets
router.get("/analytics", getAdminAnalytics);

// GET /api/admin/analytics/referrals - Last 6 months referral analytics
router.get("/analytics/referrals", getMonthlyReferralAnalytics);

// GET /api/admin/analytics/referral-trends - Last 6 months referral analytics
router.get("/analytics/referral-trends", getMonthlyReferralAnalytics);

// GET /api/admin/analytics/company-distribution - Alumni grouped by company
router.get("/analytics/company-distribution", getCompanyDistribution);

// GET /api/admin/analytics/skill-gap - Skill demand/supply analytics
router.get("/analytics/skill-gap", getSkillGapAnalytics);

// GET /api/admin/analytics/top-alumni - Top 5 alumni by received referral requests and reputation
router.get("/analytics/top-alumni", getTopAlumni);

// GET /api/admin/top-alumni - Backward-compatible top alumni endpoint
router.get("/top-alumni", getTopAlumni);

export default router;
