import { cn } from "@/lib/utils";
import type { VerificationStatus } from "@/lib/mock-data";
import { BadgeCheck, Clock } from "lucide-react";

interface ReputationBadgeProps {
  score: number;
  level?: string;
  className?: string;
}

const clampScore = (score: number) => Math.max(0, Math.min(100, Number(score) || 0));

export function getReputationColor(score: number) {
  const normalizedScore = clampScore(score);
  const level = normalizedScore >= 81 ? "elite" : normalizedScore >= 61 ? "top" : normalizedScore >= 41 ? "trusted" : normalizedScore >= 21 ? "active" : "beginner";
  const colors = {
    elite: "bg-violet-50 text-violet-700 border-violet-200",
    top: "bg-emerald-50 text-emerald-700 border-emerald-200",
    trusted: "bg-sky-50 text-sky-700 border-sky-200",
    active: "bg-amber-50 text-amber-700 border-amber-200",
    beginner: "bg-slate-50 text-slate-500 border-slate-200",
  };

  return colors[level];
}

export function ReputationBadge({ score, level, className }: ReputationBadgeProps) {
  const normalizedScore = clampScore(score);

  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium", getReputationColor(normalizedScore), className)}>
      Reputation: {normalizedScore}/100{level ? ` - ${level}` : ""}
    </span>
  );
}

export function ReputationProgress({ score, className }: ReputationBadgeProps) {
  const normalizedScore = clampScore(score);

  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-secondary", className)}>
      <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${normalizedScore}%` }} />
    </div>
  );
}

interface VerificationBadgeProps {
  status: VerificationStatus;
  className?: string;
}

export function VerificationBadge({ status, className }: VerificationBadgeProps) {
  if (status === "unverified") return null;

  const config = {
    verified: { icon: BadgeCheck, label: "Verified", cls: "text-emerald-600" },
    pending: { icon: Clock, label: "Pending", cls: "text-amber-500" },
  };

  const { icon: Icon, label, cls } = config[status];

  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium", cls, className)}>
      <Icon className="h-3.5 w-3.5" />
      {label}
    </span>
  );
}

interface AvailabilityIndicatorProps {
  available: boolean;
  className?: string;
}

export function AvailabilityIndicator({ available, className }: AvailabilityIndicatorProps) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs", className)}>
      <span className={cn("h-2 w-2 rounded-full", available ? "bg-emerald-500" : "bg-slate-400")} />
      {available ? "Accepting referrals" : "Not accepting referrals"}
    </span>
  );
}
