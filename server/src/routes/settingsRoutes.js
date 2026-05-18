import express from "express";
import { getPublicSettings } from "../controllers/settingsController.js";

const router = express.Router();

// GET /api/settings/public - Public registration settings
router.get("/public", getPublicSettings);

export default router;
