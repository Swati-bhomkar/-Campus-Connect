import User from "../models/User.js";
import { updateUserReputation } from "../utils/reputationEngine.js";

const normalizeReferralSettings = (user) => {
  const acceptingReferralRequests =
    user.acceptingReferralRequests !== undefined
      ? Boolean(user.acceptingReferralRequests)
      : user.availableForReferrals !== undefined
        ? Boolean(user.availableForReferrals)
        : true;
  const maxReferralsPerMonth = Math.min(
    100,
    Math.max(1, Number(user.maxReferralsPerMonth) || 5)
  );
  const maxResumesPerDay = Math.min(
    50,
    Math.max(1, Number(user.maxResumesPerDay) || 3)
  );
  const autoRejectLowATS = Boolean(user.autoRejectLowATS);
  const minimumATSScore = Math.min(
    100,
    Math.max(1, Number(user.minimumATSScore) || 60)
  );

  return {
    acceptingReferralRequests,
    availableForReferrals: acceptingReferralRequests,
    maxReferralsPerMonth,
    maxResumesPerDay,
    autoRejectLowATS,
    minimumATSScore,
  };
};

const PROFILE_IMAGE_PATTERN = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_PROFILE_IMAGE_BYTES = 2 * 1024 * 1024;

const getDataUrlByteSize = (dataUrl) => {
  const base64 = String(dataUrl).split(",")[1] || "";
  return Buffer.byteLength(base64, "base64");
};

const validateProfileImage = (avatar) => {
  if (!avatar) return null;

  if (typeof avatar !== "string" || !PROFILE_IMAGE_PATTERN.test(avatar)) {
    return "Profile image must be a JPG, PNG, or WEBP upload";
  }

  if (getDataUrlByteSize(avatar) > MAX_PROFILE_IMAGE_BYTES) {
    return "Profile image must be 2MB or smaller";
  }

  return null;
};

const serializeUser = (user) => {
  if (!user) return null;

  const userObject = user.toObject ? user.toObject() : user;
  delete userObject.password;

  return {
    ...userObject,
    id: userObject._id?.toString?.() || userObject.id,
    email: userObject.collegEmail,
    reputationScore: Math.max(0, Math.min(100, Number(userObject.reputationScore) || 0)),
    reputationLevel: userObject.reputationLevel || "Beginner",
    reputationStats: userObject.reputationStats || {},
    ...normalizeReferralSettings(userObject),
  };
};

/**
 * Get current user profile
 * GET /api/me
 */
export const getCurrentUser = async (req, res) => {
  try {
    const user = req.user;

    res.status(200).json({
      success: true,
      user: serializeUser(user),
    });
  } catch (error) {
    console.error("Get current user error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to get user data",
      error: error.message,
    });
  }
};

/**
 * Get all users for admin
 * GET /api/users
 */
export const getAllUsers = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Forbidden: admin access required",
      });
    }

    const users = await User.find({}).select("-password").lean();
    const userList = users.map(serializeUser);

    res.status(200).json({
      success: true,
      users: userList,
    });
  } catch (error) {
    console.error("Get all users error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch users",
      error: error.message,
    });
  }
};

/**
 * Search users with filters
 * GET /api/users/search
 */
export const searchUsers = async (req, res) => {
  try {
    const { search, role, domain, company, passOutYear, availableOnly } = req.query;
    const currentUserId = req.user._id;

    // Build filter object - always exclude current user and admins
    const filter = {
      _id: { $ne: currentUserId },
      role: { $ne: "admin" },
    };

    if (role && role !== "all") {
      filter.role = role;
    }
    if (domain && domain !== "all") {
      filter.domain = domain;
    }
    if (company && company !== "all") {
      filter.company = company;
    }
    if (passOutYear && passOutYear !== "all") {
      filter.passOutYear = Number(passOutYear);
    }
    if (availableOnly === "true") {
      filter.role = "alumni";
      filter.$or = [
        { acceptingReferralRequests: true },
        {
          acceptingReferralRequests: { $exists: false },
          availableForReferrals: true,
        },
        {
          acceptingReferralRequests: { $exists: false },
          availableForReferrals: { $exists: false },
        },
      ];
    }

    // Text search on name and skills
    if (search) {
      filter.$and = [
        ...(filter.$or ? [{ $or: filter.$or }] : []),
        {
          $or: [
            { name: { $regex: search, $options: "i" } },
            { skills: { $in: [new RegExp(search, "i")] } },
          ],
        },
      ];
      delete filter.$or;
    }

    if (search && !filter.$and) {
      filter.$or = [
        { name: { $regex: search, $options: "i" } },
        { skills: { $in: [new RegExp(search, "i")] } }
      ];
    }

    const users = await User.find(filter)
      .select("-password")
      .sort({ reputationScore: -1 })
      .lean();

    // Map _id to id and collegEmail to email
    const userList = users.map(serializeUser);

    res.status(200).json({
      success: true,
      users: userList,
    });
  } catch (error) {
    console.error("Search users error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to search users",
      error: error.message,
    });
  }
};

/**
 * Get user by ID
 * GET /api/users/:id
 */
export const getUserById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "User ID is required",
      });
    }

    const user = await User.findById(id).select("-password").lean();

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    res.status(200).json({
      success: true,
      user: serializeUser(user),
    });
  } catch (error) {
    console.error("Get user by ID error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to get user",
      error: error.message,
    });
  }
};

/**
 * Update current user profile
 * PUT /api/me
 */
export const updateCurrentUser = async (req, res) => {
  try {
    const { name, bio, skills, avatar } = req.body;
    const userId = req.user._id;

    // Validation
    if (!name || name.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: "Name is required",
      });
    }

    if (name.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Name must be less than 100 characters",
      });
    }

    if (bio && bio.length > 500) {
      return res.status(400).json({
        success: false,
        message: "Bio must be less than 500 characters",
      });
    }

    if (skills && (!Array.isArray(skills) || skills.length > 20)) {
      return res.status(400).json({
        success: false,
        message: "Skills must be an array with maximum 20 items",
      });
    }

    if (skills && skills.some(skill => typeof skill !== "string" || skill.length > 50)) {
      return res.status(400).json({
        success: false,
        message: "Each skill must be a string with maximum 50 characters",
      });
    }

    const avatarValidationError = validateProfileImage(avatar);
    if (avatarValidationError) {
      return res.status(400).json({
        success: false,
        message: avatarValidationError,
      });
    }

    // Update user (only allowed fields)
    const updateData = {
      name: name.trim(),
      bio: bio ? bio.trim() : "",
      skills: skills || [],
      avatar: avatar || "",
    };

    let updatedUser = await req.user.constructor.findByIdAndUpdate(
      userId,
      updateData,
      { new: true, runValidators: true }
    );

    if (!updatedUser) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    updatedUser = await updateUserReputation(userId);

    res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      user: serializeUser(updatedUser),
    });
  } catch (error) {
    console.error("Update current user error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update profile",
      error: error.message,
    });
  }
};

/**
 * Update alumni referral settings
 * PUT /api/users/referral-settings
 */
export const updateReferralSettings = async (req, res) => {
  try {
    if (req.user.role !== "alumni") {
      return res.status(403).json({
        success: false,
        message: "Only alumni can update referral settings",
      });
    }

    const {
      acceptingReferralRequests,
      maxReferralsPerMonth,
      maxResumesPerDay,
      autoRejectLowATS,
      minimumATSScore,
    } = req.body;

    if (typeof acceptingReferralRequests !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "Accepting referral requests must be true or false",
      });
    }

    const normalizedMaxReferrals = Number(maxReferralsPerMonth);
    if (
      !Number.isInteger(normalizedMaxReferrals) ||
      normalizedMaxReferrals < 1 ||
      normalizedMaxReferrals > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Max referrals per month must be between 1 and 100",
      });
    }

    const normalizedMaxResumes = Number(maxResumesPerDay);
    if (
      !Number.isInteger(normalizedMaxResumes) ||
      normalizedMaxResumes < 1 ||
      normalizedMaxResumes > 50
    ) {
      return res.status(400).json({
        success: false,
        message: "Max resume reviews per day must be between 1 and 50",
      });
    }

    if (typeof autoRejectLowATS !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "Auto ATS rejection must be true or false",
      });
    }

    const normalizedMinimumATSScore = Number(minimumATSScore);
    if (
      !Number.isInteger(normalizedMinimumATSScore) ||
      normalizedMinimumATSScore < 1 ||
      normalizedMinimumATSScore > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Minimum ATS score must be between 1 and 100",
      });
    }

    req.user.acceptingReferralRequests = acceptingReferralRequests;
    req.user.availableForReferrals = acceptingReferralRequests;
    req.user.maxReferralsPerMonth = normalizedMaxReferrals;
    req.user.maxResumesPerDay = normalizedMaxResumes;
    req.user.autoRejectLowATS = autoRejectLowATS;
    req.user.minimumATSScore = normalizedMinimumATSScore;
    const updatedUser = await req.user.save();

    res.status(200).json({
      success: true,
      message: "Referral settings updated successfully",
      user: serializeUser(updatedUser),
    });
  } catch (error) {
    console.error("Update referral settings error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update referral settings",
      error: error.message,
    });
  }
};
