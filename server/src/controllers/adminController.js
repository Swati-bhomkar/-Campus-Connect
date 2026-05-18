import User from "../models/User.js";
import Post from "../models/Post.js";
import ReferralRequest from "../models/ReferralRequest.js";

const monthKey = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
};

const monthLabel = (date) =>
  date.toLocaleString("en-US", { month: "short" });

const getLastSixMonthWindows = () => {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(start.getFullYear(), start.getMonth() + index, 1);
    return {
      key: monthKey(date),
      month: monthLabel(date),
      sent: 0,
      accepted: 0,
    };
  });

  return { start, end, months };
};

const calculateGrowthPercent = (current, previous) => {
  if (!previous) return current ? 100 : 0;
  return Math.round(((current - previous) / previous) * 100);
};

const buildMonthlyReferralAnalytics = async () => {
  const { start, end, months } = getLastSixMonthWindows();

  const referralsByMonth = await ReferralRequest.aggregate([
    {
      $match: {
        createdAt: { $gte: start, $lt: end },
      },
    },
    {
      $group: {
        _id: {
          month: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
          status: "$status",
        },
        count: { $sum: 1 },
      },
    },
  ]);

  const monthMap = new Map(months.map((item) => [item.key, { ...item }]));

  referralsByMonth.forEach((item) => {
    const month = monthMap.get(item._id.month);
    if (!month) return;

    month.sent += item.count;
    if (item._id.status === "accepted") {
      month.accepted += item.count;
    }
  });

  return Array.from(monthMap.values());
};

const buildTopAlumni = async () => {
  const alumni = await User.aggregate([
    { $match: { role: "alumni" } },
    {
      $lookup: {
        from: "referralrequests",
        let: { alumniId: "$_id" },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ["$alumniId", "$$alumniId"] },
                  { $eq: ["$status", "successful"] },
                ],
              },
            },
          },
          { $count: "count" },
        ],
        as: "successfulReferralStats",
      },
    },
    {
      $addFields: {
        successfulReferrals: {
          $ifNull: [{ $arrayElemAt: ["$successfulReferralStats.count", 0] }, 0],
        },
        normalizedReputationScore: { $ifNull: ["$reputationScore", 0] },
      },
    },
    { $sort: { successfulReferrals: -1, normalizedReputationScore: -1, name: 1 } },
    { $limit: 5 },
    {
      $project: {
        _id: 1,
        name: 1,
        avatar: 1,
        company: 1,
        domain: 1,
        reputationScore: "$normalizedReputationScore",
        referrals: "$successfulReferrals",
      },
    },
  ]);

  return alumni.map((user) => ({
    id: user._id.toString(),
    name: user.name,
    avatar: user.avatar || "",
    company: user.company || "",
    domain: user.domain || "",
    referrals: Number(user.referrals) || 0,
    reputationScore: Number(user.reputationScore) || 0,
  }));
};

export const getMonthlyReferralAnalytics = async (req, res) => {
  try {
    const monthlyReferrals = await buildMonthlyReferralAnalytics();

    res.status(200).json({
      success: true,
      monthlyReferrals,
    });
  } catch (error) {
    console.error("Get monthly referral analytics error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch referral analytics",
    });
  }
};

export const getTopAlumni = async (req, res) => {
  try {
    const topAlumni = await buildTopAlumni();

    res.status(200).json({
      success: true,
      topAlumni,
    });
  } catch (error) {
    console.error("Get top alumni error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch top alumni",
    });
  }
};

export const getAdminDashboard = async (req, res) => {
  try {
    const now = new Date();
    const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const nextMonthStart = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const previousMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    const [
      totalUsers,
      totalStudents,
      totalAlumni,
      totalReferrals,
      acceptedReferrals,
      currentMonthReferrals,
      previousMonthReferrals,
      pendingVerifications,
      flaggedAuthorIds,
      monthlyReferrals,
      topAlumni,
    ] = await Promise.all([
      User.countDocuments({}),
      User.countDocuments({ role: "student" }),
      User.countDocuments({ role: "alumni" }),
      ReferralRequest.countDocuments({}),
      ReferralRequest.countDocuments({ status: "accepted" }),
      ReferralRequest.countDocuments({
        createdAt: { $gte: currentMonthStart, $lt: nextMonthStart },
      }),
      ReferralRequest.countDocuments({
        createdAt: { $gte: previousMonthStart, $lt: currentMonthStart },
      }),
      User.countDocuments({ companyVerified: "pending" }),
      Post.distinct("authorId", { flagged: true }),
      buildMonthlyReferralAnalytics(),
      buildTopAlumni(),
    ]);

    res.status(200).json({
      success: true,
      dashboard: {
        stats: {
          totalUsers,
          totalStudents,
          totalAlumni,
          totalReferrals,
          acceptedReferrals,
          referralMonthlyGrowthPercent: calculateGrowthPercent(
            currentMonthReferrals,
            previousMonthReferrals
          ),
          pendingVerifications,
          flaggedUsers: flaggedAuthorIds.length,
        },
        monthlyReferrals,
        topAlumni,
      },
    });
  } catch (error) {
    console.error("Get admin dashboard error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch admin dashboard",
    });
  }
};
