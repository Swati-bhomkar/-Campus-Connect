import { isUploadedAvatar } from "@/lib/utils";

// API Base URL configuration
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

export class ApiError extends Error {
  code?: string;
  status?: number;

  constructor(message: string, options: { code?: string; status?: number } = {}) {
    super(message);
    this.name = "ApiError";
    this.code = options.code;
    this.status = options.status;
  }
}

/**
 * Get authorization headers with JWT token
 */
const getAuthHeaders = () => {
  const token = localStorage.getItem("token");

  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

const normalizeReferralRequest = (request: any) => ({
  ...request,
  id: request.id || request._id,
  requesterId:
    request.requesterId?.id ||
    request.requesterId?._id ||
    request.requesterId,
  alumniId:
    request.alumniId?.id ||
    request.alumniId?._id ||
    request.alumniId,
  referralPostId:
    request.referralPostId?.id ||
    request.referralPostId?._id ||
    request.referralPostId,
});

const normalizeUser = (user: any) => {
  const acceptingReferralRequests =
    user.acceptingReferralRequests !== undefined
      ? Boolean(user.acceptingReferralRequests)
      : user.availableForReferrals !== undefined
        ? Boolean(user.availableForReferrals)
        : true;

  return {
    ...user,
    _id: user._id || user.id,
    id: user.id || user._id,
    email: user.email || user.collegeEmail || user.collegEmail,
    reputationScore: Math.max(0, Math.min(100, Number(user.reputationScore) || 0)),
    reputationLevel: user.reputationLevel || "Beginner",
    reputationStats: user.reputationStats || {},
    acceptingReferralRequests,
    availableForReferrals: acceptingReferralRequests,
    maxReferralsPerMonth: Math.min(
      100,
      Math.max(1, Number(user.maxReferralsPerMonth) || 5)
    ),
    maxResumesPerDay: Math.min(
      50,
      Math.max(1, Number(user.maxResumesPerDay) || 3)
    ),
    autoRejectLowATS: Boolean(user.autoRejectLowATS),
    minimumATSScore: Math.min(
      100,
      Math.max(1, Number(user.minimumATSScore) || 60)
    ),
  };
};

const normalizeNotification = (notification: any) => {
  const connection = notification.connectionId;

  return {
    ...notification,
    id: notification.id || notification._id,
    read: Boolean(notification.read ?? notification.isRead),
    isRead: Boolean(notification.isRead ?? notification.read),
    relatedPostId:
      notification.relatedPostId?.id ||
      notification.relatedPostId?._id ||
      notification.relatedPostId,
    connectionId:
      connection?.id ||
      connection?._id ||
      connection ||
      null,
    connectionStatus:
      notification.connectionStatus ||
      connection?.status ||
      null,
  };
};

const readFileAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read file"));

    reader.readAsDataURL(file);
  });

/**
 * Get current user profile
 */
export const getCurrentUser = async () => {
  const response = await fetch(`${API_BASE_URL}/api/me`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to get user data");
  }

  return normalizeUser(data.user);
};

/**
 * Get all users for admin
 */
export const getAllUsers = async () => {
  const response = await fetch(`${API_BASE_URL}/api/users`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to fetch users");
  }

  return data.users.map(normalizeUser);
};

/**
 * Get admin dashboard stats, referral chart data, and top alumni.
 */
export const getAdminDashboard = async () => {
  const response = await fetch(`${API_BASE_URL}/api/admin/dashboard`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to fetch admin dashboard");
  }

  return data.dashboard;
};

/**
 * Get all datasets for the admin analytics page.
 */
export const getAdminAnalytics = async () => {
  const response = await fetch(`${API_BASE_URL}/api/admin/analytics`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to fetch admin analytics");
  }

  return data.analytics;
};

/**
 * Get last 6 months referral analytics for admin.
 */
export const getAdminReferralAnalytics = async () => {
  const response = await fetch(`${API_BASE_URL}/api/admin/analytics/referral-trends`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to fetch referral analytics");
  }

  return data.monthlyReferrals;
};

/**
 * Get alumni company distribution for admin analytics.
 */
export const getAdminCompanyDistribution = async () => {
  const response = await fetch(`${API_BASE_URL}/api/admin/analytics/company-distribution`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to fetch company distribution");
  }

  return data.companyDistribution;
};

/**
 * Get skill gap analytics for admin.
 */
export const getAdminSkillGap = async () => {
  const response = await fetch(`${API_BASE_URL}/api/admin/analytics/skill-gap`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to fetch skill gap analytics");
  }

  return data.skillGaps;
};

/**
 * Get top alumni leaderboard for admin.
 */
export const getAdminTopAlumni = async () => {
  const response = await fetch(`${API_BASE_URL}/api/admin/analytics/top-alumni`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to fetch top alumni");
  }

  return data.topAlumni;
};

/**
 * Get public registration settings.
 */
export const getPublicSettings = async () => {
  const response = await fetch(`${API_BASE_URL}/api/settings/public`, {
    method: "GET",
    headers: { "Content-Type": "application/json" },
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to fetch settings");
  }

  return data.settings;
};

/**
 * Get admin platform settings.
 */
export const getAdminSettings = async () => {
  const response = await fetch(`${API_BASE_URL}/api/admin/settings`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to fetch settings");
  }

  return data.settings;
};

/**
 * Update admin platform settings.
 */
export const updateAdminSettings = async (settings: {
  allowedEmailDomains: string[];
  globalReferralLimit: number;
  autoPromoteAlumni: boolean;
}) => {
  const response = await fetch(`${API_BASE_URL}/api/admin/settings`, {
    method: "PUT",
    headers: getAuthHeaders(),
    body: JSON.stringify(settings),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to save settings");
  }

  return data.settings;
};

/**
 * Search users with filters
 */
export const searchUsers = async (filters: {
  search?: string;
  role?: string;
  domain?: string;
  company?: string;
  passOutYear?: string;
  availableOnly?: boolean;
}) => {
  const params = new URLSearchParams();

  if (filters.search) {
    params.append("search", filters.search);
  }

  if (filters.role && filters.role !== "all") {
    params.append("role", filters.role);
  }

  if (filters.domain && filters.domain !== "all") {
    params.append("domain", filters.domain);
  }

  if (filters.company && filters.company !== "all") {
    params.append("company", filters.company);
  }

  if (filters.passOutYear && filters.passOutYear !== "all") {
    params.append("passOutYear", filters.passOutYear);
  }

  if (filters.availableOnly) {
    params.append("availableOnly", "true");
  }

  const response = await fetch(
    `${API_BASE_URL}/api/users/search?${params}`,
    {
      method: "GET",
      headers: getAuthHeaders(),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to search users");
  }

  return data.users.map(normalizeUser);
};

/**
 * Get user by ID
 */
export const getUserById = async (id: string) => {
  const response = await fetch(`${API_BASE_URL}/api/users/${id}`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to get user");
  }

  return normalizeUser(data.user);
};

/**
 * Update current user profile
 */
export const updateCurrentUser = async (userData: {
  name?: string;
  bio?: string;
  skills?: string[];
  avatar?: string;
}) => {
  const normalizedUserData = {
    ...userData,
    avatar: isUploadedAvatar(userData.avatar) ? userData.avatar : "",
  };

  const response = await fetch(`${API_BASE_URL}/api/me`, {
    method: "PUT",
    headers: getAuthHeaders(),
    body: JSON.stringify(normalizedUserData),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to update profile");
  }

  return normalizeUser(data.user);
};

/**
 * Update alumni referral availability settings
 */
export const updateReferralSettings = async (settings: {
  acceptingReferralRequests: boolean;
  maxReferralsPerMonth: number;
  maxResumesPerDay: number;
  autoRejectLowATS: boolean;
  minimumATSScore: number;
}) => {
  const response = await fetch(`${API_BASE_URL}/api/users/referral-settings`, {
    method: "PUT",
    headers: getAuthHeaders(),
    body: JSON.stringify(settings),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to update referral settings");
  }

  return normalizeUser(data.user);
};

/**
 * Send connection request
 */
export const sendConnectionRequest = async (
  toUserId: string,
  purpose: string
) => {
  const response = await fetch(`${API_BASE_URL}/api/connections`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({ toUserId, purpose }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || "Failed to send connection request"
    );
  }

  return data;
};

/**
 * Get accepted connections for current user
 */
export const getConnections = async () => {
  const response = await fetch(`${API_BASE_URL}/api/connections`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to get connections");
  }

  return data.connections;
};

/**
 * Get connection count for current user
 */
export const getConnectionCount = async () => {
  const response = await fetch(
    `${API_BASE_URL}/api/connections/count`,
    {
      method: "GET",
      headers: getAuthHeaders(),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || "Failed to get connection count"
    );
  }

  return data.count;
};

/**
 * Get connection status with another user
 */
export const getConnectionStatus = async (userId: string) => {
  const response = await fetch(
    `${API_BASE_URL}/api/connections/status/${userId}`,
    {
      method: "GET",
      headers: getAuthHeaders(),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || "Failed to get connection status"
    );
  }

  return data;
};

/**
 * Get unread notification count
 */
export const getUnreadNotificationCount = async () => {
  const response = await fetch(
    `${API_BASE_URL}/api/notifications/unread-count`,
    {
      method: "GET",
      headers: getAuthHeaders(),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || "Failed to get unread count"
    );
  }

  return data;
};

/**
 * Cancel connection request
 */
export const cancelConnectionRequest = async (userId: string) => {
  const response = await fetch(
    `${API_BASE_URL}/api/connections/${userId}`,
    {
      method: "DELETE",
      headers: getAuthHeaders(),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || "Failed to cancel connection request"
    );
  }

  return data;
};

/**
 * Get notifications for current user
 */
export const getNotifications = async () => {
  const response = await fetch(`${API_BASE_URL}/api/notifications`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || "Failed to get notifications"
    );
  }

  return data.notifications.map(normalizeNotification);
};

/**
 * Mark all notifications as read
 */
export const markAllNotificationsRead = async () => {
  const response = await fetch(
    `${API_BASE_URL}/api/notifications/read-all`,
    {
      method: "PUT",
      headers: getAuthHeaders(),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || "Failed to mark notifications as read"
    );
  }

  return data;
};

/**
 * Accept a connection request
 */
export const acceptConnection = async (connectionId: string) => {
  const response = await fetch(
    `${API_BASE_URL}/api/connections/${connectionId}/accept`,
    {
      method: "PUT",
      headers: getAuthHeaders(),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || "Failed to accept connection"
    );
  }

  return data;
};

/**
 * Reject a connection request
 */
export const rejectConnection = async (connectionId: string) => {
  const response = await fetch(
    `${API_BASE_URL}/api/connections/${connectionId}/reject`,
    {
      method: "PUT",
      headers: getAuthHeaders(),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || "Failed to reject connection"
    );
  }

  return data;
};

/**
 * Create a new post
 */
export const createPost = async (postData: {
  type: string;
  title: string;
  description: string;
  company: string;
  domain: string;
  metadata: object;
  imageUrl?: string;
  expiresAt?: string | null;
}) => {
  const response = await fetch(`${API_BASE_URL}/api/posts`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify(postData),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to create post");
  }

  return data.post;
};

/**
 * Delete a post owned by current user
 */
export const deletePost = async (id: string) => {
  const response = await fetch(`${API_BASE_URL}/api/posts/${id}`, {
    method: "DELETE",
    headers: getAuthHeaders(),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to delete post");
  }

  return data;
};

/**
 * Get all posts for admin moderation
 */
export const getAdminPosts = async () => {
  const response = await fetch(`${API_BASE_URL}/api/posts/admin/all`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to fetch posts");
  }

  return data.posts;
};

/**
 * Delete any post as admin
 */
export const deleteAdminPost = async (id: string) => {
  const response = await fetch(`${API_BASE_URL}/api/posts/admin/${id}`, {
    method: "DELETE",
    headers: getAuthHeaders(),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to delete post");
  }

  return data;
};

/**
 * Set a post's flagged status as admin
 */
export const toggleAdminPostFlag = async (
  id: string,
  options: { flagged?: boolean; flagReason?: string } = {}
) => {
  const response = await fetch(`${API_BASE_URL}/api/admin/posts/${id}/flag`, {
    method: "PATCH",
    headers: getAuthHeaders(),
    body: JSON.stringify(options),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to update post flag");
  }

  return data.post;
};

/**
 * Get current user's posts
 */
export const getMyPosts = async () => {
  const response = await fetch(`${API_BASE_URL}/api/posts/me`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to fetch posts");
  }

  return data.posts;
};

/**
 * Get network feed posts
 */
export const getFeedPosts = async () => {
  const response = await fetch(`${API_BASE_URL}/api/posts/feed`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || "Failed to fetch feed posts"
    );
  }

  return data.posts;
};

/**
 * Get a single post by ID
 */
export const getPostById = async (id: string) => {
  const response = await fetch(`${API_BASE_URL}/api/posts/${id}`, {
    method: "GET",
    headers: getAuthHeaders(),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Failed to fetch post");
  }

  return data.post;
};

/**
 * Upload a referral resume PDF and return its accessible URL
 */
export const uploadReferralResume = async (file: File) => {
  const fileData = await readFileAsDataUrl(file);

  const response = await fetch(
    `${API_BASE_URL}/api/referrals/resume`,
    {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({
        fileName: file.name,
        fileData,
      }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new ApiError(data.message || "Failed to upload resume", {
      code: data.error,
      status: response.status,
    });
  }

  return data.resumeUrl;
};

/**
 * Create a referral request
 */
export const createReferralRequest = async (requestData: {
  referralPostId: string;
  motivation?: string;
  linkedinUrl?: string;
  resumeUrl: string;
}) => {
  const response = await fetch(`${API_BASE_URL}/api/referrals`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify(requestData),
  });

  const data = await response.json();

  if (!response.ok) {
    const validationMessage = data.errors
      ?.map((error: any) => error.msg)
      .join(", ");

    throw new ApiError(
      validationMessage ||
        data.message ||
        "Failed to create referral request",
      {
        code: data.error,
        status: response.status,
      }
    );
  }

  return normalizeReferralRequest(data.data);
};

/**
 * Get sent referral requests
 */
export const getSentReferralRequests = async () => {
  const response = await fetch(
    `${API_BASE_URL}/api/referrals/sent`,
    {
      method: "GET",
      headers: getAuthHeaders(),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || "Failed to fetch sent requests"
    );
  }

  return data.data.map(normalizeReferralRequest);
};

/**
 * Get received referral requests
 */
export const getReceivedReferralRequests = async () => {
  const response = await fetch(
    `${API_BASE_URL}/api/referrals/received`,
    {
      method: "GET",
      headers: getAuthHeaders(),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || "Failed to fetch received requests"
    );
  }

  return data.data.map(normalizeReferralRequest);
};

/**
 * Update referral request status
 */
export const updateReferralRequestStatus = async (
  requestId: string,
  status: "accepted" | "rejected" | "successful"
) => {
  const response = await fetch(
    `${API_BASE_URL}/api/referrals/${requestId}/status`,
    {
      method: "PATCH",
      headers: getAuthHeaders(),
      body: JSON.stringify({ status }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.message || "Failed to update request status"
    );
  }

  return normalizeReferralRequest(data.data);
};

/**
 * Run ATS analysis for a received referral request
 */
export const analyzeReferralAts = async (
  requestId: string
) => {
  const response = await fetch(
    `${API_BASE_URL}/api/referrals/${requestId}/analyze-ats`,
    {
      method: "POST",
      headers: getAuthHeaders(),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new ApiError(data.message || "Failed to run ATS analysis", {
      code: data.error,
      status: response.status,
    });
  }

  return {
    atsScore: data.atsScore,
    atsReport: {
      summary: data.summary || "",
      matchedSkills: data.matchedSkills || [],
      missingSkills: data.missingSkills || [],
      strengths: data.strengths || [],
      weaknesses: data.weaknesses || [],
      recommendation: data.recommendation || "",
    },
  };
};

/**
 * Send a message to the career chatbot
 */
export const sendChatMessage = async (
  message: string
) => {
  const response = await fetch(`${API_BASE_URL}/api/chat`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({ message }),
  });

  const data = await response.json().catch(() => ({
    success: false,
    reply: "Invalid server response",
  }));

  if (!response.ok) {
    throw new Error(
      data.reply ||
        data.message ||
        "Failed to get chatbot response"
    );
  }

  return data as {
    success: boolean;
    intent?: string;
    reply: string;
  };
};


