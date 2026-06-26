import express from "express";
import { authenticateToken } from "../middleware/auth.js";
import Notification from "../models/Notification.js";

const router = express.Router();

// GET /api/notifications
router.get("/", authenticateToken, async (req, res) => {
  try {
    const notifications = await Notification.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .populate("userId", "name")
      .populate("connectionId", "status fromUserId toUserId purpose")
      .lean();

    const normalizedNotifications = notifications.map((notification) => {
      const connection = notification.connectionId;
      const connectionId = connection?._id?.toString?.() || connection?.toString?.() || null;
      const connectionStatus = connection?.status || null;
      const isHandledConnectionRequest =
        notification.type === "connection_request" &&
        (connectionStatus === "accepted" || connectionStatus === "rejected");

      return {
        ...notification,
        id: notification._id.toString(),
        title: isHandledConnectionRequest
          ? `Connection ${connectionStatus === "accepted" ? "Accepted" : "Rejected"}`
          : notification.title,
        message: isHandledConnectionRequest
          ? `You ${connectionStatus === "accepted" ? "accepted" : "rejected"} this connection request`
          : notification.message,
        read: Boolean(notification.read),
        isRead: Boolean(notification.isRead ?? notification.read),
        connectionId,
        connectionStatus,
      };
    });

    res.json({
      success: true,
      notifications: normalizedNotifications,
    });
  } catch (error) {
    console.error("Get notifications error:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
});

// PUT /api/notifications/read-all
router.put("/read-all", authenticateToken, async (req, res) => {
  try {
    await Notification.updateMany(
      { userId: req.user._id, read: false },
      { read: true, isRead: true }
    );

    res.json({
      success: true,
      message: "All notifications marked as read",
    });
  } catch (error) {
    console.error("Mark read error:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
});

// GET /api/notifications/unread-count
router.get("/unread-count", authenticateToken, async (req, res) => {
  try {
    const unreadCount = await Notification.countDocuments({
      userId: req.user._id,
      read: false,
    });

    res.json({
      success: true,
      unreadCount,
    });
  } catch (error) {
    console.error("Get unread count error:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
});

export default router;
