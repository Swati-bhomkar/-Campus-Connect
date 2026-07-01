const IDENTITY_CONFIDENCE_THRESHOLD = 85;
const IDENTITY_MISMATCH_MESSAGE = "This resume appears to belong to another person.";

export class IdentityMismatchError extends Error {
  constructor(message = IDENTITY_MISMATCH_MESSAGE) {
    super(message);
    this.name = "IdentityMismatchError";
    this.code = "identity_mismatch";
    this.statusCode = 400;
  }
}

const normalizeIdentityText = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const normalizeEmail = (value) => String(value || "").trim().toLowerCase();

const normalizePhone = (value) => String(value || "").replace(/\D/g, "").slice(-10);

const unique = (items) => [...new Set(items.filter(Boolean))];

const extractEmails = (resumeText) =>
  unique(String(resumeText || "").match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || [])
    .map(normalizeEmail);

const extractPhones = (resumeText) =>
  unique(
    (String(resumeText || "").match(/(?:\+?\d[\s().-]*){10,15}/g) || [])
      .map(normalizePhone)
      .filter((phone) => phone.length >= 10)
  );

const looksLikeNameLine = (line) => {
  const cleaned = String(line || "").trim();
  const normalized = normalizeIdentityText(cleaned);

  if (!normalized || normalized.length < 2 || normalized.length > 80) return false;
  if (/@|https?:|www\.|linkedin|github/i.test(cleaned)) return false;
  if (/\d{3,}/.test(cleaned)) return false;
  if (
    /\b(resume|curriculum|vitae|cv|email|phone|mobile|contact|address|profile|summary|objective|education|skills|experience|project)\b/i.test(
      cleaned
    )
  ) {
    return false;
  }
  if (
    /\b(software|frontend|front end|backend|back end|full stack|developer|engineer|analyst|designer|intern|student|candidate|portfolio)\b/i.test(
      cleaned
    )
  ) {
    return false;
  }

  const words = normalized.split(" ");
  return words.length <= 5 && words.every((word) => /^[a-z]+$/.test(word) || word.length === 1);
};

export const extractResumeIdentity = (resumeText) => {
  const lines = String(resumeText || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 30);

  const name = lines.find(looksLikeNameLine) || "";

  return {
    name,
    emails: extractEmails(resumeText),
    phones: extractPhones(resumeText),
  };
};

export const buildUserIdentity = (user) => ({
  name: String(user?.name || "").trim(),
  email: normalizeEmail(user?.collegEmail || user?.collegeEmail || user?.email || ""),
  phone: normalizePhone(user?.phone || user?.mobile || user?.phoneNumber || ""),
});

const tokenIsCompatible = (left, right) =>
  left === right ||
  (left.length === 1 && right.startsWith(left)) ||
  (right.length === 1 && left.startsWith(right));

export const compareNames = (userName, resumeName) => {
  const userTokens = normalizeIdentityText(userName).split(" ").filter(Boolean);
  const resumeTokens = normalizeIdentityText(resumeName).split(" ").filter(Boolean);

  if (!userTokens.length || !resumeTokens.length) return "inconclusive";
  if (normalizeIdentityText(userName) === normalizeIdentityText(resumeName)) return "match";

  if (!tokenIsCompatible(userTokens[0], resumeTokens[0])) return "mismatch";
  if (userTokens[0] !== resumeTokens[0]) return "inconclusive";

  const shorter = userTokens.length <= resumeTokens.length ? userTokens : resumeTokens;
  const longer = userTokens.length <= resumeTokens.length ? resumeTokens : userTokens;
  const compatiblePrefix = shorter.every((token, index) => tokenIsCompatible(token, longer[index] || ""));

  return compatiblePrefix ? "match" : "inconclusive";
};

export const compareEmails = (userEmail, resumeEmails) => {
  const normalizedUserEmail = normalizeEmail(userEmail);
  const normalizedResumeEmails = (resumeEmails || []).map(normalizeEmail).filter(Boolean);

  if (!normalizedUserEmail || !normalizedResumeEmails.length) return "inconclusive";
  return normalizedResumeEmails.includes(normalizedUserEmail) ? "match" : "mismatch";
};

export const comparePhones = (userPhone, resumePhones) => {
  const normalizedUserPhone = normalizePhone(userPhone);
  const normalizedResumePhones = (resumePhones || []).map(normalizePhone).filter(Boolean);

  if (!normalizedUserPhone || !normalizedResumePhones.length) return "inconclusive";
  return normalizedResumePhones.includes(normalizedUserPhone) ? "match" : "mismatch";
};

export const runDeterministicIdentityVerification = (userIdentity, resumeIdentity) => {
  const emailResult = compareEmails(userIdentity.email, resumeIdentity.emails);
  const phoneResult = comparePhones(userIdentity.phone, resumeIdentity.phones);
  const nameResult = compareNames(userIdentity.name, resumeIdentity.name);

  if (emailResult === "match" || phoneResult === "match") {
    return { status: "pass", reason: "A strong contact identifier matches.", signals: { emailResult, phoneResult, nameResult } };
  }

  if (nameResult === "match") {
    return { status: "pass", reason: "The resume name is compatible with the authenticated user.", signals: { emailResult, phoneResult, nameResult } };
  }

  if (emailResult === "mismatch" || phoneResult === "mismatch") {
    return { status: "fail", reason: "A strong contact identifier belongs to someone else.", signals: { emailResult, phoneResult, nameResult } };
  }

  if (nameResult === "mismatch") {
    return { status: "fail", reason: "The resume name clearly differs from the authenticated user.", signals: { emailResult, phoneResult, nameResult } };
  }

  return { status: "inconclusive", reason: "Deterministic identity signals were incomplete.", signals: { emailResult, phoneResult, nameResult } };
};

const buildIdentityVerificationPrompt = (userIdentity, resumeIdentity, resumeText) => `You verify whether a resume belongs to the authenticated student.

Return ONLY valid JSON:
{
  "belongsToUser": boolean,
  "confidence": number,
  "reason": string
}

Rules:
- Allow abbreviations, initials, middle names, and missing contact information.
- Treat matching college email or phone as strong evidence.
- Treat a clearly different person name as mismatch.
- If uncertain, use confidence below ${IDENTITY_CONFIDENCE_THRESHOLD}.

Authenticated student:
Name: ${userIdentity.name || "missing"}
Email: ${userIdentity.email || "missing"}
Phone: ${userIdentity.phone || "missing"}

Extracted resume identity:
Name: ${resumeIdentity.name || "missing"}
Emails: ${(resumeIdentity.emails || []).join(", ") || "missing"}
Phones: ${(resumeIdentity.phones || []).join(", ") || "missing"}

Resume excerpt:
"""
${String(resumeText || "").slice(0, 6000)}
"""`;

const extractJsonObject = (content) => {
  const text = String(content || "").trim();
  const fencedMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");

  if (start === -1 || end === -1 || end <= start) {
    throw new Error("AI response did not contain a JSON object");
  }

  return JSON.parse(candidate.slice(start, end + 1));
};

const callGroqIdentityModel = async (prompt) => {
  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: process.env.GROQ_IDENTITY_MODEL || process.env.GROQ_ATS_MODEL || "llama-3.1-8b-instant",
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "Return deterministic resume identity verification as valid JSON only." },
        { role: "user", content: prompt },
      ],
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error?.message || "Groq identity verification failed");
  }

  return data.choices?.[0]?.message?.content;
};

const callOpenIdentityModel = async (prompt) => {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: process.env.OPENAI_IDENTITY_MODEL || process.env.OPENAI_ATS_MODEL || "gpt-4o-mini",
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "Return deterministic resume identity verification as valid JSON only." },
        { role: "user", content: prompt },
      ],
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error?.message || "OpenAI identity verification failed");
  }

  return data.choices?.[0]?.message?.content;
};

const verifyIdentityWithAi = async (userIdentity, resumeIdentity, resumeText) => {
  const prompt = buildIdentityVerificationPrompt(userIdentity, resumeIdentity, resumeText);
  const content = process.env.GROQ_API_KEY
    ? await callGroqIdentityModel(prompt)
    : process.env.OPENAI_API_KEY
      ? await callOpenIdentityModel(prompt)
      : null;

  if (!content) {
    return { belongsToUser: true, confidence: 0, reason: "Identity AI unavailable; allowing ATS to avoid blocking uncertain cases." };
  }

  const result = extractJsonObject(content);

  return {
    belongsToUser: Boolean(result.belongsToUser),
    confidence: Math.max(0, Math.min(100, Math.round(Number(result.confidence) || 0))),
    reason: String(result.reason || "").trim(),
  };
};

export const verifyResumeIdentityBeforeAts = async (resumeText, user) => {
  const userIdentity = buildUserIdentity(user);
  const resumeIdentity = extractResumeIdentity(resumeText);
  const deterministicResult = runDeterministicIdentityVerification(userIdentity, resumeIdentity);

  if (deterministicResult.status === "pass") {
    return { passed: true, method: "deterministic", ...deterministicResult };
  }

  if (deterministicResult.status === "fail") {
    throw new IdentityMismatchError();
  }

  let aiResult;
  try {
    aiResult = await verifyIdentityWithAi(userIdentity, resumeIdentity, resumeText);
  } catch (error) {
    return {
      passed: true,
      method: "ai_unavailable",
      aiResult: { belongsToUser: true, confidence: 0, reason: error.message },
      deterministicResult,
    };
  }

  if (!aiResult.belongsToUser && aiResult.confidence >= IDENTITY_CONFIDENCE_THRESHOLD) {
    throw new IdentityMismatchError();
  }

  return { passed: true, method: "ai", aiResult, deterministicResult };
};

export const isIdentityMismatchError = (error) =>
  error instanceof IdentityMismatchError || error?.code === "identity_mismatch";
