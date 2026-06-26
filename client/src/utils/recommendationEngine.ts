import type { User } from "@/lib/mock-data";

export type RecommendationCandidate = {
  user: User;
  score: number;
  hint: string;
};

const skillClusters: Record<string, string[]> = {
  frontend: [
    "react",
    "next.js",
    "nextjs",
    "vue",
    "html",
    "css",
    "tailwind",
    "typescript",
    "javascript",
    "figma",
    "accessibility",
    "react native",
  ],
  backend: [
    "node.js",
    "nodejs",
    "express",
    "mongodb",
    "java",
    "spring boot",
    "microservices",
    "kafka",
    "go",
    "grpc",
    "postgresql",
    "redis",
    "rest apis",
    "mern",
  ],
  ai: [
    "python",
    "tensorflow",
    "machine learning",
    "ml",
    "pytorch",
    "nlp",
    "opencv",
    "statistics",
  ],
  cybersecurity: ["owasp", "networking", "pentesting", "linux", "ctf"],
  cloud: ["aws", "azure", "docker", "kubernetes", "ci/cd", "terraform", "devops"],
  data: ["sql", "spark", "airflow", "snowflake", "analytics", "data engineering"],
  product: ["product strategy", "analytics", "figma", "sql"],
};

const domainClusters: Record<string, string[]> = {
  frontend: ["frontend development", "web development", "full stack development", "software engineering"],
  backend: ["backend engineering", "software engineering", "full stack development"],
  ai: ["ai/ml", "machine learning", "data science"],
  cybersecurity: ["cybersecurity", "network security"],
  cloud: ["cloud computing", "devops"],
  data: ["data science", "data engineering"],
  product: ["product management"],
};

const normalize = (value?: string | null) =>
  String(value || "")
    .trim()
    .toLowerCase();

const clamp = (value: number, min = 0, max = 100) => Math.max(min, Math.min(max, value));

const getUserId = (user: User) => user.id || user._id || "";

const getSkillClusterNames = (skill: string) => {
  const normalizedSkill = normalize(skill);

  return Object.entries(skillClusters)
    .filter(([, skills]) => skills.includes(normalizedSkill))
    .map(([cluster]) => cluster);
};

const getDomainClusterNames = (domain: string) => {
  const normalizedDomain = normalize(domain);

  return Object.entries(domainClusters)
    .filter(([, domains]) => domains.includes(normalizedDomain))
    .map(([cluster]) => cluster);
};

const hasSharedValue = (left: string[], right: string[]) =>
  left.some((value) => right.includes(value));

const calculateSemanticSkillScore = (currentUser: User, candidate: User) => {
  const currentSkills = (currentUser.skills || []).map(normalize).filter(Boolean);
  const candidateSkills = (candidate.skills || []).map(normalize).filter(Boolean);

  if (!currentSkills.length || !candidateSkills.length) return 0;

  const currentSkillSet = new Set(currentSkills);
  const candidateSkillSet = new Set(candidateSkills);
  const exactMatches = currentSkills.filter((skill) => candidateSkillSet.has(skill)).length;
  const relatedMatches = currentSkills.filter((skill) => {
    if (candidateSkillSet.has(skill)) return false;

    const currentClusters = getSkillClusterNames(skill);
    return candidateSkills.some((candidateSkill) =>
      hasSharedValue(currentClusters, getSkillClusterNames(candidateSkill)),
    );
  }).length;
  const candidateClusterCoverage = candidateSkills.filter((skill) => {
    const candidateClusters = getSkillClusterNames(skill);
    return currentSkills.some((currentSkill) =>
      hasSharedValue(candidateClusters, getSkillClusterNames(currentSkill)),
    );
  }).length;

  const denominator = Math.max(currentSkillSet.size, 1);
  const exactScore = (exactMatches / denominator) * 70;
  const relatedScore = (relatedMatches / denominator) * 22;
  const coverageScore = (candidateClusterCoverage / Math.max(candidateSkillSet.size, 1)) * 8;

  return clamp(exactScore + relatedScore + coverageScore);
};

const calculateDomainMatchScore = (currentUser: User, candidate: User) => {
  const currentDomain = normalize(currentUser.domain);
  const candidateDomain = normalize(candidate.domain);

  if (!currentDomain || !candidateDomain) return 0;
  if (currentDomain === candidateDomain) return 100;

  const currentDomainClusters = getDomainClusterNames(currentDomain);
  const candidateDomainClusters = getDomainClusterNames(candidateDomain);

  return hasSharedValue(currentDomainClusters, candidateDomainClusters) ? 70 : 0;
};

const getRecencyScore = (user: User & { updatedAt?: string; createdAt?: string }) => {
  const dateValue = user.updatedAt || user.createdAt || user.joinedAt;
  const timestamp = dateValue ? Date.parse(dateValue) : NaN;

  if (Number.isNaN(timestamp)) return 25;

  const daysSinceActivity = (Date.now() - timestamp) / (1000 * 60 * 60 * 24);

  if (daysSinceActivity <= 14) return 100;
  if (daysSinceActivity <= 45) return 80;
  if (daysSinceActivity <= 90) return 60;
  if (daysSinceActivity <= 180) return 40;
  return 20;
};

const calculateActivityScore = (user: User) => {
  const stats = user.reputationStats || {};
  const storedActivity = Number(stats.activityScore);
  const availabilityScore =
    user.role === "alumni" && (user.acceptingReferralRequests ?? user.availableForReferrals)
      ? 15
      : 0;
  const postScore = clamp(Number(stats.postsCount || 0) * 8, 0, 25);
  const connectionScore = clamp(Number(stats.connectionsCount || 0) * 4, 0, 20);
  const referralScore = clamp(
    Number(stats.acceptedReferrals || 0) * 8 +
      Number(stats.successfulReferrals || 0) * 10 +
      Number(user.referralCount || 0) * 2,
    0,
    25,
  );
  const recencyScore = getRecencyScore(user) * 0.15;
  const behaviorScore = availabilityScore + postScore + connectionScore + referralScore + recencyScore;

  return clamp(storedActivity ? storedActivity * 0.55 + behaviorScore * 0.45 : behaviorScore);
};

export const calculateRecommendationScore = (currentUser: User, candidate: User) => {
  if (!currentUser || !candidate) return 0;
  if (getUserId(currentUser) && getUserId(currentUser) === getUserId(candidate)) return 0;
  if (candidate.role === "admin") return 0;

  const semanticSkillScore = calculateSemanticSkillScore(currentUser, candidate);
  const domainMatch = calculateDomainMatchScore(currentUser, candidate);
  const activityScore = calculateActivityScore(candidate);
  const reputationScore = clamp(Number(candidate.reputationScore) || 0);

  return clamp(
    semanticSkillScore * 0.45 +
      domainMatch * 0.25 +
      activityScore * 0.2 +
      reputationScore * 0.1,
  );
};

export const generateRecommendationHint = (currentUser: User, candidate: User) => {
  const currentSkills = (currentUser.skills || []).map(normalize);
  const candidateSkills = (candidate.skills || []).map(normalize);
  const exactSkill = currentSkills.find((skill) => candidateSkills.includes(skill));
  const domainScore = calculateDomainMatchScore(currentUser, candidate);
  const activityScore = calculateActivityScore(candidate);
  const acceptsReferrals =
    candidate.role === "alumni" && (candidate.acceptingReferralRequests ?? candidate.availableForReferrals);
  const acceptedReferrals = Number(candidate.reputationStats?.acceptedReferrals || 0);
  const successfulReferrals = Number(candidate.reputationStats?.successfulReferrals || 0);

  if (exactSkill) return `Strong ${exactSkill.replace(/\b\w/g, (char) => char.toUpperCase())} skill match`;
  if (domainScore >= 100 && activityScore >= 55) return "Same domain + active contributor";
  if (domainScore >= 70) return "Related career domain";
  if (acceptsReferrals && (acceptedReferrals > 0 || successfulReferrals > 0 || candidate.referralCount > 0)) {
    return "Frequently helps students";
  }
  if (activityScore >= 60) return "Active platform contributor";
  if ((candidate.reputationScore || 0) >= 75) return "High reputation in the network";

  return "Relevant profile match";
};

export const getTopRecommendedUsers = (
  currentUser: User,
  users: User[],
  limit = 5,
): RecommendationCandidate[] =>
  users
    .filter((user) => getUserId(user) !== getUserId(currentUser) && user.role !== "admin")
    .map((user) => ({
      user,
      score: calculateRecommendationScore(currentUser, user),
      hint: generateRecommendationHint(currentUser, user),
    }))
    .sort((left, right) => {
      if (right.score !== left.score) return right.score - left.score;
      if ((right.user.reputationScore || 0) !== (left.user.reputationScore || 0)) {
        return (right.user.reputationScore || 0) - (left.user.reputationScore || 0);
      }
      return left.user.name.localeCompare(right.user.name);
    })
    .slice(0, limit);
