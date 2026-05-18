import AppSettings from "../models/AppSettings.js";

const SETTINGS_KEY = "platform";
const DEFAULT_SETTINGS = {
  allowedEmailDomains: ["klebcahubli.in"],
  globalReferralLimit: 5,
  autoPromoteAlumni: true,
};

const normalizeDomain = (domain) =>
  String(domain || "")
    .trim()
    .toLowerCase()
    .replace(/^@+/, "");

const normalizeDomains = (domains) => {
  const normalized = Array.isArray(domains)
    ? domains.map(normalizeDomain).filter(Boolean)
    : DEFAULT_SETTINGS.allowedEmailDomains;

  return [...new Set(normalized)];
};

export const serializeSettings = (settings) => ({
  allowedEmailDomains: normalizeDomains(settings.allowedEmailDomains),
  globalReferralLimit: Math.min(100, Math.max(1, Number(settings.globalReferralLimit) || DEFAULT_SETTINGS.globalReferralLimit)),
  autoPromoteAlumni: Boolean(settings.autoPromoteAlumni),
});

export const getAppSettings = async () => {
  const settings = await AppSettings.findOneAndUpdate(
    { singletonKey: SETTINGS_KEY },
    { $setOnInsert: { singletonKey: SETTINGS_KEY, ...DEFAULT_SETTINGS } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).lean();

  return serializeSettings(settings);
};

export const updateAppSettings = async (settingsData) => {
  const normalized = {
    allowedEmailDomains: normalizeDomains(settingsData.allowedEmailDomains),
    globalReferralLimit: Math.min(100, Math.max(1, Number(settingsData.globalReferralLimit) || DEFAULT_SETTINGS.globalReferralLimit)),
    autoPromoteAlumni: Boolean(settingsData.autoPromoteAlumni),
  };

  const settings = await AppSettings.findOneAndUpdate(
    { singletonKey: SETTINGS_KEY },
    { $set: normalized, $setOnInsert: { singletonKey: SETTINGS_KEY } },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
  ).lean();

  return serializeSettings(settings);
};

export const isEmailDomainAllowed = async (email) => {
  const domain = normalizeDomain(String(email || "").split("@")[1]);
  if (!domain) return false;

  const settings = await getAppSettings();
  return settings.allowedEmailDomains.includes(domain);
};

export const maybePromoteStudentToAlumni = async (user) => {
  if (!user || user.role !== "student") return user;

  const settings = await getAppSettings();
  if (!settings.autoPromoteAlumni) return user;

  const passOutYear = Number(user.passOutYear);
  const currentYear = new Date().getFullYear();
  if (!Number.isInteger(passOutYear) || passOutYear > currentYear) return user;

  user.role = "alumni";
  user.currentStatus = user.currentStatus || "studying";
  user.availableForReferrals = false;
  user.acceptingReferralRequests = false;
  user.accountStatus = user.accountStatus || "limited";
  return user.save();
};
