import Post from "../models/Post.js";
import Connection from "../models/Connection.js";
import ReferralRequest from "../models/ReferralRequest.js";
import Notification from "../models/Notification.js";
import mongoose from "mongoose";
import { updateUserReputation } from "../utils/reputationEngine.js";

const POST_FLAGGED_NOTIFICATION_MESSAGE =
  "Your post has been flagged by the admin for violating community guidelines. This post is temporarily hidden from your connections.";

const activePostFilter = () => ({
  $or: [
    { expiresAt: null },
    { expiresAt: { $exists: false } },
    { expiresAt: { $gte: new Date() } },
  ],
});

const normalizeExpiresAt = (expiresAt) => {
  const normalizedInput = typeof expiresAt === "string" ? expiresAt.trim() : expiresAt;

  if (normalizedInput === undefined || normalizedInput === null || normalizedInput === "") {
    return null;
  }

  const parsedDate = typeof normalizedInput === "string" && /^\d{4}-\d{2}-\d{2}$/.test(normalizedInput)
    ? new Date(`${normalizedInput}T23:59:59.999`)
    : new Date(normalizedInput);
  if (Number.isNaN(parsedDate.getTime())) {
    throw new Error("Invalid expiry date");
  }

  if (parsedDate < new Date()) {
    throw new Error("Expiry date cannot be in the past");
  }

  return parsedDate;
};

const metadataFieldsByType = {
  job_opening: [
    "roleTitle",
    "location",
    "applicationLink",
    "eligibleBatches",
    "referralAvailable",
  ],
  internship_opening: [
    "internshipDuration",
    "mode",
    "applicationLink",
    "eligibleBatches",
    "ppoAvailable",
  ],
  referral_opportunity: [
    "roleTitle",
    "ppoAvailable",
  ],
  event: [
    "eventCategory",
    "eventMode",
    "registrationLink",
    "eventDate",
  ],
  internship_achievement: [
    "roleTitle",
    "duration",
    "stipendStatus",
    "certificateLink",
  ],
  hackathon_achievement: [
    "hackathonName",
    "position",
    "teamSize",
    "projectTitle",
  ],
};

const sanitizeMetadata = (type, metadata = {}) => {
  const allowedFields = metadataFieldsByType[type] || [];

  return allowedFields.reduce((sanitized, field) => {
    if (metadata[field] !== undefined) {
      sanitized[field] = metadata[field];
    }
    return sanitized;
  }, {});
};

const getReferralSettings = (author) => ({
  acceptingReferralRequests:
    author?.acceptingReferralRequests !== undefined
      ? Boolean(author.acceptingReferralRequests)
      : author?.availableForReferrals !== undefined
        ? Boolean(author.availableForReferrals)
        : true,
  maxReferralsPerMonth: Math.min(100, Math.max(1, Number(author?.maxReferralsPerMonth) || 5)),
  maxResumesPerDay: Math.min(50, Math.max(1, Number(author?.maxResumesPerDay) || 3)),
});

const visiblePostFilter = () => ({
  status: "published",
  flagged: { $ne: true },
});

const currentMonthBounds = () => {
  const now = new Date();
  return {
    start: new Date(now.getFullYear(), now.getMonth(), 1),
    end: new Date(now.getFullYear(), now.getMonth() + 1, 1),
  };
};

const currentDayBounds = () => {
  const now = new Date();
  return {
    start: new Date(now.getFullYear(), now.getMonth(), now.getDate()),
    end: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1),
  };
};

const transformPost = (post, author = post.authorId, availability = {}) => {
  const settings = getReferralSettings(author);
  const rawAuthorId = author?._id || post.authorId?._id || post.authorId;

  return {
  id: post._id.toString(),
  authorId: rawAuthorId?.toString?.() || "",
  type: post.type,
  title: post.title,
  description: post.description,
  company: post.company || author?.company || "Unknown Company",
  domain: post.domain || author?.domain || "",
  batch: author?.passOutYear,
  createdAt: post.createdAt.toISOString(),
  expiresAt: post.expiresAt ? post.expiresAt.toISOString() : null,
  imageUrl: post.imageUrl,
  status: post.status,
  flagged: post.flagged,
  flaggedBy: post.flaggedBy?.toString?.() || null,
  flaggedAt: post.flaggedAt ? post.flaggedAt.toISOString() : null,
  flagReason: post.flagReason || "",
  metadata: post.metadata,
  authorName: author?.name || "",
  authorAvatar: author?.avatar || "",
  authorCompany: author?.company || "",
  authorSkills: Array.isArray(author?.skills) ? author.skills : [],
  authorAcceptingReferralRequests: settings.acceptingReferralRequests,
  authorCanSendReferralRequest:
    settings.acceptingReferralRequests &&
    (availability.monthlyReferralRequestCount ?? 0) < settings.maxReferralsPerMonth,
  authorCanAcceptResumeReview:
    (availability.dailyResumeReviewCount ?? 0) < settings.maxResumesPerDay,
  authorMaxReferralsPerMonth: settings.maxReferralsPerMonth,
  authorMaxResumesPerDay: settings.maxResumesPerDay,
  };
};

const emitNotificationToUser = (req, userId, notification) => {
  const io = req.app?.get?.("io");
  if (!io) return;

  const payload = notification.toObject ? notification.toObject() : notification;
  const normalizedPayload = {
    ...payload,
    id: payload._id?.toString?.() || payload.id,
  };

  io.to(userId.toString()).emit("notification", normalizedPayload);
};

const adminAuthorFields = "name avatar company domain passOutYear skills acceptingReferralRequests availableForReferrals maxReferralsPerMonth maxResumesPerDay";

const getPostAvailabilityByAuthor = async (authorIds) => {
  const uniqueAuthorIds = [...new Set(authorIds.map((id) => id?.toString()).filter(Boolean))];
  if (!uniqueAuthorIds.length) return {};

  const { start: monthStart, end: monthEnd } = currentMonthBounds();
  const { start: dayStart, end: dayEnd } = currentDayBounds();

  const [referralCounts, resumeReviewCounts] = await Promise.all([
    ReferralRequest.aggregate([
      {
        $match: {
          alumniId: { $in: uniqueAuthorIds.map((id) => new mongoose.Types.ObjectId(id)) },
          status: { $in: ["pending", "accepted", "successful"] },
          createdAt: { $gte: monthStart, $lt: monthEnd },
        },
      },
      { $group: { _id: "$alumniId", count: { $sum: 1 } } },
    ]),
    Connection.aggregate([
      {
        $match: {
          toUserId: { $in: uniqueAuthorIds.map((id) => new mongoose.Types.ObjectId(id)) },
          purpose: "resume_review",
          status: { $in: ["pending", "accepted"] },
          createdAt: { $gte: dayStart, $lt: dayEnd },
        },
      },
      { $group: { _id: "$toUserId", count: { $sum: 1 } } },
    ]),
  ]);

  const availability = Object.fromEntries(
    uniqueAuthorIds.map((id) => [
      id,
      {
        monthlyReferralRequestCount: 0,
        dailyResumeReviewCount: 0,
      },
    ])
  );

  referralCounts.forEach((item) => {
    availability[item._id.toString()].monthlyReferralRequestCount = item.count;
  });
  resumeReviewCounts.forEach((item) => {
    availability[item._id.toString()].dailyResumeReviewCount = item.count;
  });

  return availability;
};

/**
 * Create a new post
 * POST /api/posts
 */
export const createPost = async (req, res) => {
  try {
    const { type, title, description, company, domain, metadata, imageUrl, expiresAt } = req.body;
    const authorId = req.user._id;
    const normalizedExpiresAt = normalizeExpiresAt(expiresAt);
    const sanitizedMetadata = sanitizeMetadata(type, metadata);

    const post = new Post({
      authorId,
      type,
      title,
      description,
      company,
      domain,
      metadata: sanitizedMetadata,
      imageUrl: imageUrl || null,
      expiresAt: normalizedExpiresAt,
    });

    await post.save();
    await updateUserReputation(authorId);

    // Return post with author info
    const postResponse = post.toObject();
    postResponse.id = postResponse._id.toString();
    delete postResponse._id;
    delete postResponse.__v;

    // Add lightweight author fields
    postResponse.authorName = req.user.name;
    postResponse.authorAvatar = req.user.avatar || "";
    postResponse.authorCompany = req.user.company || "";
    postResponse.authorSkills = Array.isArray(req.user.skills) ? req.user.skills : [];
    postResponse.authorAcceptingReferralRequests =
      req.user.acceptingReferralRequests !== undefined
        ? Boolean(req.user.acceptingReferralRequests)
        : req.user.availableForReferrals !== undefined
          ? Boolean(req.user.availableForReferrals)
          : true;
    postResponse.authorCanSendReferralRequest = postResponse.authorAcceptingReferralRequests;
    postResponse.authorCanAcceptResumeReview = true;
    postResponse.authorMaxReferralsPerMonth = Math.min(100, Math.max(1, Number(req.user.maxReferralsPerMonth) || 5));
    postResponse.authorMaxResumesPerDay = Math.min(50, Math.max(1, Number(req.user.maxResumesPerDay) || 3));
    postResponse.expiresAt = post.expiresAt ? post.expiresAt.toISOString() : null;

    res.status(201).json({
      success: true,
      post: postResponse,
    });
  } catch (error) {
    console.error("Create post error:", error);
    res.status(400).json({
      success: false,
      message: error.message || "Failed to create post",
    });
  }
};

/**
 * Get current user's posts
 * GET /api/posts/me
 */
export const getMyPosts = async (req, res) => {
  try {
    const posts = await Post.find({
      authorId: req.user._id,
      status: { $in: ["published", "flagged"] },
      ...activePostFilter(),
    })
      .sort({ createdAt: -1 })
      .lean();

    const availabilityByAuthor = await getPostAvailabilityByAuthor([req.user._id]);
    const authorAvailability = availabilityByAuthor[req.user._id.toString()] || {};
    const transformedPosts = posts.map(post => transformPost(post, req.user, authorAvailability));

    res.status(200).json({
      success: true,
      posts: transformedPosts,
    });
  } catch (error) {
    console.error("Get my posts error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch posts",
    });
  }
};

/**
 * Get network feed posts (current user + connected users)
 * GET /api/posts/feed
 */
export const getFeedPosts = async (req, res) => {
  try {
    const currentUserId = req.user._id;

    // Get accepted connections
    const connections = await Connection.find({
      $or: [
        { fromUserId: currentUserId },
        { toUserId: currentUserId }
      ],
      status: "accepted",
    }).lean();

    // Extract connected user IDs
    const connectedUserIds = connections.map(conn => 
      conn.fromUserId.toString() === currentUserId.toString() 
        ? conn.toUserId 
        : conn.fromUserId
    );

    // Include current user
    const authorIds = [currentUserId, ...connectedUserIds];

    // Get posts from current user and connected users
    const posts = await Post.find({
      authorId: { $in: authorIds },
      ...visiblePostFilter(),
      ...activePostFilter(),
    })
      .sort({ createdAt: -1 })
      .populate("authorId", adminAuthorFields)
      .lean();

    const availabilityByAuthor = await getPostAvailabilityByAuthor(posts.map(post => post.authorId?._id || post.authorId));
    const transformedPosts = posts.map(post => {
      const authorId = post.authorId?._id?.toString?.() || post.authorId?.toString?.();
      return transformPost(post, post.authorId, availabilityByAuthor[authorId] || {});
    });

    res.status(200).json({
      success: true,
      posts: transformedPosts,
    });
  } catch (error) {
    console.error("Get feed posts error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch feed posts",
    });
  }
};

/**
 * Get all posts for admin moderation
 * GET /api/posts/admin/all
 */
export const getAdminPosts = async (req, res) => {
  try {
    const posts = await Post.find({})
      .sort({ createdAt: -1 })
      .populate("authorId", adminAuthorFields)
      .lean();

    const availabilityByAuthor = await getPostAvailabilityByAuthor(
      posts.map(post => post.authorId?._id || post.authorId)
    );
    const transformedPosts = posts.map(post => {
      const authorId = post.authorId?._id?.toString?.() || post.authorId?.toString?.();
      return transformPost(post, post.authorId, availabilityByAuthor[authorId] || {});
    });

    res.status(200).json({
      success: true,
      posts: transformedPosts,
    });
  } catch (error) {
    console.error("Get admin posts error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch posts",
    });
  }
};

/**
 * Flag or unflag a post as admin
 * PATCH /api/admin/posts/:postId/flag
 * PATCH /api/posts/admin/:id/flag
 */
export const updateAdminPostFlag = async (req, res) => {
  try {
    const id = req.params.postId || req.params.id;

    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({
        success: false,
        message: "Invalid post ID",
      });
    }

    const post = await Post.findById(id);
    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found",
      });
    }

    const shouldFlag = typeof req.body.flagged === "boolean" ? req.body.flagged : true;
    const wasFlagged = Boolean(post.flagged);
    const flagReason = typeof req.body.flagReason === "string" ? req.body.flagReason.trim() : "";

    if (flagReason.length > 500) {
      return res.status(400).json({
        success: false,
        message: "Flag reason must be 500 characters or less",
      });
    }

    post.flagged = shouldFlag;
    post.status = shouldFlag ? "flagged" : "published";
    post.flaggedBy = shouldFlag ? req.user._id : null;
    post.flaggedAt = shouldFlag ? new Date() : null;
    post.flagReason = shouldFlag ? flagReason : "";
    await post.save();
    await updateUserReputation(post.authorId);

    let notification = null;
    if (shouldFlag && !wasFlagged) {
      notification = await Notification.create({
        userId: post.authorId,
        type: "post_flagged",
        title: "Post Flagged",
        message: POST_FLAGGED_NOTIFICATION_MESSAGE,
        relatedPostId: post._id,
        linkTo: "/notifications",
        read: false,
        isRead: false,
      });

      emitNotificationToUser(req, post.authorId, notification);
    }

    const populatedPost = await Post.findById(id)
      .populate("authorId", adminAuthorFields)
      .lean();
    const transformedPost = transformPost(populatedPost, populatedPost.authorId);

    res.status(200).json({
      success: true,
      message: post.flagged ? "Post flagged successfully" : "Post unflagged successfully",
      post: transformedPost,
      notification,
    });
  } catch (error) {
    console.error("Admin flag post error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update post flag",
    });
  }
};

/**
 * Delete any post as admin
 * DELETE /api/posts/admin/:id
 */
export const deleteAdminPost = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({
        success: false,
        message: "Invalid post ID",
      });
    }

    const post = await Post.findById(id);
    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found",
      });
    }

    const authorId = post.authorId;
    await post.deleteOne();
    await updateUserReputation(authorId);

    res.status(200).json({
      success: true,
      message: "Post deleted successfully",
    });
  } catch (error) {
    console.error("Admin delete post error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete post",
    });
  }
};

/**
 * Get a single post by ID
 * GET /api/posts/:id
 */
export const getPostById = async (req, res) => {
  try {
    const { id } = req.params;

    // Support both id and _id during migration
    const query = id.match(/^[0-9a-fA-F]{24}$/) ? { _id: id } : { id };

    const post = await Post.findOne({
      ...query,
      status: { $in: ["published", "flagged"] },
      ...activePostFilter(),
    })
      .populate("authorId", adminAuthorFields)
      .lean();

    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found",
      });
    }

    // Check if user can view this post (own post or connected user)
    const currentUserId = req.user._id;
    const isOwnPost = post.authorId._id.toString() === currentUserId.toString();
    const isAdmin = req.user.role === "admin";

    if (post.flagged && !isOwnPost && !isAdmin) {
      return res.status(404).json({
        success: false,
        message: "Post not found",
      });
    }

    if (!isOwnPost && !isAdmin) {
      // Check if connected
      const connection = await Connection.findOne({
        $or: [
          { fromUserId: currentUserId, toUserId: post.authorId._id },
          { fromUserId: post.authorId._id, toUserId: currentUserId }
        ],
        status: "accepted",
      });

      if (!connection) {
        return res.status(403).json({
          success: false,
          message: "You can only view posts from your connections",
        });
      }
    }

    const availabilityByAuthor = await getPostAvailabilityByAuthor([post.authorId._id]);
    const transformedPost = transformPost(
      post,
      post.authorId,
      availabilityByAuthor[post.authorId._id.toString()] || {}
    );

    res.status(200).json({
      success: true,
      post: transformedPost,
    });
  } catch (error) {
    console.error("Get post by ID error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch post",
    });
  }
};

/**
 * Delete a post owned by the current user
 * DELETE /api/posts/:id
 */
export const deletePost = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({
        success: false,
        message: "Invalid post ID",
      });
    }

    const post = await Post.findById(id);
    if (!post) {
      return res.status(404).json({
        success: false,
        message: "Post not found",
      });
    }

    if (post.authorId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "You can only delete your own posts",
      });
    }

    await post.deleteOne();
    await updateUserReputation(req.user._id);

    res.status(200).json({
      success: true,
      message: "Post deleted successfully",
    });
  } catch (error) {
    console.error("Delete post error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete post",
    });
  }
};

