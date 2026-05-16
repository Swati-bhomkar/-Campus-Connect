import Connection from "../models/Connection.js";
import Post from "../models/Post.js";
import ReferralRequest from "../models/ReferralRequest.js";
import User from "../models/User.js";

const clampScore = (score) => Math.max(0, Math.min(100, Math.round(Number(score) || 0)));

export const getReputationLevel = (score) => {
  const normalizedScore = clampScore(score);

  if (normalizedScore <= 20) return "Beginner";
  if (normalizedScore <= 40) return "Active";
  if (normalizedScore <= 60) return "Trusted";
  if (normalizedScore <= 80) return "Top Contributor";
  return "Elite";
};

const isProfileComplete = (user) =>
  Boolean(
    user?.name &&
      user?.collegEmail &&
      user?.registrationNumber &&
      user?.domain &&
      user?.passOutYear &&
      Array.isArray(user?.skills) &&
      user.skills.length > 0 &&
      user?.bio
  );

const daysAgo = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

const calculateActivityScore = ({ recentPosts, recentConnections, recentReferralUpdates }) =>
  recentPosts + recentConnections + recentReferralUpdates;

export const calculateStudentReputation = (userData) => {
  const stats = userData.reputationStats || {};
  const score =
    (stats.postsCount || 0) * 2 +
    (stats.connectionsCount || 0) * 3 +
    (stats.acceptedReferrals || 0) * 8 +
    (stats.rejectedReferrals || 0) * -4 +
    (stats.avgATSScore > 80 ? 5 : 0) +
    (stats.avgATSScore > 0 && stats.avgATSScore < 60 ? -3 : 0) +
    (userData.profileComplete ? 2 : 0) +
    (stats.participationCount || 0) * 4 +
    (stats.spamCases || 0) * -5 +
    (stats.activityScore === 0 ? -2 : 0);

  return clampScore(score);
};

export const calculateAlumniReputation = (userData) => {
  const stats = userData.reputationStats || {};
  const score =
    (stats.acceptedReferrals || 0) * 6 +
    (stats.successfulReferrals || 0) * 10 +
    (stats.opportunityPosts || 0) * 3 +
    (stats.activityScore > 0 ? 2 : -5) +
    (stats.ignoredRequests > 5 ? -3 : 0) +
    (stats.spamCases || 0) * -6;

  return clampScore(score);
};

const getAverageAtsScore = async (userId) => {
  const [result] = await ReferralRequest.aggregate([
    {
      $match: {
        requesterId: userId,
        atsScore: { $type: "number" },
      },
    },
    {
      $group: {
        _id: "$requesterId",
        avgATSScore: { $avg: "$atsScore" },
      },
    },
  ]);

  return result ? clampScore(result.avgATSScore) : 0;
};

const getLatestActivityAt = (user, posts, connections, referrals) => {
  const dates = [
    user.updatedAt,
    user.createdAt,
    ...posts.map((post) => post.updatedAt || post.createdAt),
    ...connections.map((connection) => connection.updatedAt || connection.createdAt),
    ...referrals.map((referral) => referral.statusUpdatedAt || referral.updatedAt || referral.createdAt),
  ].filter(Boolean);

  return dates.length ? new Date(Math.max(...dates.map((date) => new Date(date).getTime()))) : null;
};

export const updateUserReputation = async (userId) => {
  const user = await User.findById(userId);
  if (!user) return null;
  if (user.role === "admin") return user;

  const recentCutoff = daysAgo(30);
  const ignoredCutoff = daysAgo(14);

  const [connections, posts, sentReferrals, receivedReferrals, avgATSScore] = await Promise.all([
    Connection.find({
      $or: [{ fromUserId: user._id }, { toUserId: user._id }],
      status: "accepted",
    }).select("createdAt updatedAt").lean(),
    Post.find({ authorId: user._id }).select("type flagged createdAt updatedAt status").lean(),
    ReferralRequest.find({ requesterId: user._id })
      .select("status atsScore statusUpdatedAt createdAt updatedAt")
      .lean(),
    ReferralRequest.find({ alumniId: user._id })
      .select("status statusUpdatedAt createdAt updatedAt")
      .lean(),
    getAverageAtsScore(user._id),
  ]);

  const relevantReferrals = user.role === "alumni" ? receivedReferrals : sentReferrals;
  const latestActivityAt = getLatestActivityAt(user, posts, connections, relevantReferrals);
  const recentPosts = posts.filter((post) => new Date(post.createdAt) >= recentCutoff).length;
  const recentConnections = connections.filter((connection) => new Date(connection.updatedAt || connection.createdAt) >= recentCutoff).length;
  const recentReferralUpdates = relevantReferrals.filter((referral) => new Date(referral.statusUpdatedAt || referral.updatedAt || referral.createdAt) >= recentCutoff).length;
  const activityScore =
    latestActivityAt && latestActivityAt >= recentCutoff
      ? calculateActivityScore({ recentPosts, recentConnections, recentReferralUpdates })
      : 0;

  const acceptedStatuses = ["accepted", "successful"];
  const commonStats = {
    connectionsCount: connections.length,
    postsCount: posts.filter((post) => post.status !== "archived").length,
    acceptedReferrals: relevantReferrals.filter((referral) => acceptedStatuses.includes(referral.status)).length,
    rejectedReferrals: relevantReferrals.filter((referral) => referral.status === "rejected").length,
    successfulReferrals: relevantReferrals.filter((referral) => referral.status === "successful").length,
    activityScore,
    avgATSScore,
  };

  const extendedStats = {
    ...commonStats,
    participationCount: posts.filter((post) => ["event", "hackathon_achievement"].includes(post.type)).length,
    opportunityPosts: posts.filter((post) => ["job_opening", "internship_opening", "referral_opportunity"].includes(post.type)).length,
    spamCases: posts.filter((post) => post.flagged).length,
    ignoredRequests: receivedReferrals.filter(
      (referral) => referral.status === "pending" && new Date(referral.createdAt) < ignoredCutoff
    ).length,
  };

  const reputationInput = {
    ...user.toObject(),
    profileComplete: isProfileComplete(user),
    reputationStats: extendedStats,
  };
  const reputationScore =
    user.role === "alumni"
      ? calculateAlumniReputation(reputationInput)
      : calculateStudentReputation(reputationInput);

  user.reputationScore = reputationScore;
  user.reputationLevel = getReputationLevel(reputationScore);
  user.reputationStats = commonStats;

  await user.save();
  return user;
};
