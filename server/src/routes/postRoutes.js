import express from "express";
import {
  createPost,
  deleteAdminPost,
  deletePost,
  getAdminPosts,
  getMyPosts,
  getFeedPosts,
  getPostById,
  updateAdminPostFlag,
} from "../controllers/postController.js";
import { authenticateToken, requireAdmin } from "../middleware/auth.js";

const router = express.Router();

// All routes require authentication
router.use(authenticateToken);

// POST /api/posts - Create a new post
router.post("/", createPost);

// GET /api/posts/me - Get current user's posts
router.get("/me", getMyPosts);

// GET /api/posts/feed - Get network feed posts
router.get("/feed", getFeedPosts);

// GET /api/posts/admin/all - Get all posts for admin moderation
router.get("/admin/all", requireAdmin, getAdminPosts);

// PATCH /api/posts/admin/:id/flag - Toggle or set a post's flagged status as admin
router.patch("/admin/:id/flag", requireAdmin, updateAdminPostFlag);

// DELETE /api/posts/admin/:id - Delete any post as admin
router.delete("/admin/:id", requireAdmin, deleteAdminPost);

// DELETE /api/posts/:id - Delete current user's post
router.delete("/:id", deletePost);

// GET /api/posts/:id - Get a single post by ID
router.get("/:id", getPostById);

export default router;
