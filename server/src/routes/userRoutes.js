import express from "express";
import {
  getAllUsers,
  searchUsers,
  getUserById,
  updateReferralSettings,
} from "../controllers/userController.js";
import { authenticateToken } from "../middleware/auth.js";

const router = express.Router();

// All routes require authentication
router.use(authenticateToken);

// GET /api/users - Get all users for admin
router.get("/", getAllUsers);

// GET /api/users/search - Search users with filters
router.get("/search", searchUsers);

// PUT /api/users/referral-settings - Update alumni referral availability settings
router.put("/referral-settings", updateReferralSettings);

// GET /api/users/:id - Get user by ID
router.get("/:id", getUserById);

export default router;
