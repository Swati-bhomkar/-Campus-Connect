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

const normalizeSkill = (skill) =>
  String(skill || "")
    .trim()
    .replace(/\s+/g, " ");

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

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
                $eq: ["$alumniId", "$$alumniId"],
              },
            },
          },
          { $count: "count" },
        ],
        as: "referralRequestStats",
      },
    },
    {
      $addFields: {
        referralRequestsReceived: {
          $ifNull: [{ $arrayElemAt: ["$referralRequestStats.count", 0] }, 0],
        },
        normalizedReputationScore: { $ifNull: ["$reputationScore", 0] },
      },
    },
    { $sort: { referralRequestsReceived: -1, normalizedReputationScore: -1, name: 1 } },
    { $limit: 5 },
    {
      $project: {
        _id: 1,
        name: 1,
        avatar: 1,
        company: 1,
        domain: 1,
        reputationScore: "$normalizedReputationScore",
        referrals: "$referralRequestsReceived",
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

const buildTopStudentsByReputation = async () => {
  const students = await User.find({ role: "student" })
    .sort({ reputationScore: -1, name: 1 })
    .limit(5)
    .select("name avatar reputationScore reputationLevel")
    .lean();

  return students.map((student) => ({
    id: student._id.toString(),
    name: student.name,
    avatar: student.avatar || "",
    reputationScore: Number(student.reputationScore) || 0,
    reputationLevel: student.reputationLevel || "Beginner",
  }));
};

const buildTopCompany = async () => {
  const rows = await User.aggregate([
    { $match: { company: { $type: "string", $ne: "" } } },
    { $project: { company: { $trim: { input: "$company" } } } },
    { $match: { company: { $ne: "" } } },
    { $group: { _id: "$company", count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
    { $limit: 1 },
    { $project: { _id: 0, company: "$_id", count: 1 } },
  ]);

  if (!rows.length) return { company: "", count: 0 };
  return { company: rows[0].company, count: Number(rows[0].count) || 0 };
};

const buildCompanyDistribution = async () => {
  const companies = await User.aggregate([
    {
      $match: {
        role: "alumni",
        company: { $type: "string", $ne: "" },
      },
    },
    {
      $project: {
        company: { $trim: { input: "$company" } },
      },
    },
    {
      $match: {
        company: { $ne: "" },
      },
    },
    {
      $group: {
        _id: "$company",
        count: { $sum: 1 },
      },
    },
    { $sort: { count: -1, _id: 1 } },
    { $limit: 8 },
    {
      $project: {
        _id: 0,
        company: "$_id",
        count: 1,
      },
    },
  ]);

  return companies.map((item) => ({
    company: item.company,
    count: Number(item.count) || 0,
  }));
};

const buildSkillGapAnalytics = async () => {
  const supplyRows = await User.aggregate([
    { $match: { role: { $in: ["student", "alumni"] } } },
    { $unwind: "$skills" },
    {
      $project: {
        skill: { $trim: { input: "$skills" } },
      },
    },
    { $match: { skill: { $ne: "" } } },
    {
      $group: {
        _id: { $toLower: "$skill" },
        skill: { $first: "$skill" },
        supplyCount: { $sum: 1 },
      },
    },
  ]);

  if (!supplyRows.length) return [];

  const relevantPostTypes = [
    "job_opening",
    "internship_opening",
    "referral_opportunity",
  ];
  const posts = await Post.find({ type: { $in: relevantPostTypes } })
    .select("title description domain company metadata")
    .lean();

  const skillDemandCounts = new Map(
    supplyRows.map((row) => [row._id, { skill: normalizeSkill(row.skill), demandCount: 0 }])
  );

  posts.forEach((post) => {
    const metadataText = Object.values(post.metadata || {})
      .flat()
      .join(" ");
    const searchableText = [
      post.title,
      post.description,
      post.domain,
      post.company,
      metadataText,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    supplyRows.forEach((row) => {
      const skill = normalizeSkill(row.skill);
      if (!skill) return;

      const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegExp(skill.toLowerCase())}([^a-z0-9]|$)`);
      if (pattern.test(searchableText)) {
        const current = skillDemandCounts.get(row._id);
        current.demandCount += 1;
      }
    });
  });

  const maxDemand = Math.max(1, ...Array.from(skillDemandCounts.values()).map((item) => item.demandCount));
  const maxSupply = Math.max(1, ...supplyRows.map((row) => Number(row.supplyCount) || 0));

  return supplyRows
    .map((row) => {
      const demandCount = skillDemandCounts.get(row._id)?.demandCount || 0;
      const supplyCount = Number(row.supplyCount) || 0;

      return {
        skill: normalizeSkill(row.skill),
        demand: Math.round((demandCount / maxDemand) * 100),
        supply: Math.round((supplyCount / maxSupply) * 100),
        demandCount,
        supplyCount,
      };
    })
    .filter((item) => item.demandCount > 0 || item.supplyCount > 0)
    .sort((a, b) => b.demandCount - a.demandCount || b.supplyCount - a.supplyCount || a.skill.localeCompare(b.skill))
    .slice(0, 6);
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

export const getCompanyDistribution = async (req, res) => {
  try {
    const companyDistribution = await buildCompanyDistribution();

    res.status(200).json({
      success: true,
      companyDistribution,
    });
  } catch (error) {
    console.error("Get company distribution error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch company distribution",
    });
  }
};

export const getSkillGapAnalytics = async (req, res) => {
  try {
    const skillGaps = await buildSkillGapAnalytics();

    res.status(200).json({
      success: true,
      skillGaps,
    });
  } catch (error) {
    console.error("Get skill gap analytics error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch skill gap analytics",
    });
  }
};

export const getAdminAnalytics = async (req, res) => {
  try {
    const [
      referralTrends,
      companyDistribution,
      skillGaps,
      topAlumni,
    ] = await Promise.all([
      buildMonthlyReferralAnalytics(),
      buildCompanyDistribution(),
      buildSkillGapAnalytics(),
      buildTopAlumni(),
    ]);

    res.status(200).json({
      success: true,
      analytics: {
        referralTrends,
        companyDistribution,
        skillGaps,
        topAlumni,
      },
    });
  } catch (error) {
    console.error("Get admin analytics error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch admin analytics",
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
      topStudents,
      topCompany,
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
      buildTopStudentsByReputation(),
      buildTopCompany(),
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
          topCompany: topCompany || { company: "", count: 0 },
        },
        monthlyReferrals,
        topAlumni,
        topStudents,
        topCompany,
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
