import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ReputationBadge, ReputationProgress, VerificationBadge, AvailabilityIndicator } from "@/components/StatusBadges";
import type { User } from "@/lib/mock-data";
import { UserPlus, Eye, Sparkles } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { cn, formatName, renderAvatar } from "@/lib/utils";
import { useState, useEffect } from "react";
import { getConnectionStatus, sendConnectionRequest, cancelConnectionRequest } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";

interface ProfileCardProps {
  user: User;
  showActions?: boolean;
  compact?: boolean;
  className?: string;
  recommendationHint?: string;
  aiBadgeRank?: number;
}

export function ProfileCard({
  user,
  showActions = true,
  compact = false,
  className,
  recommendationHint,
  aiBadgeRank,
}: ProfileCardProps) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [connectionStatus, setConnectionStatus] = useState<"none" | "pending" | "accepted">("none");
  const [isConnecting, setIsConnecting] = useState(false);
  const displayName = formatName(user.name);
  const acceptingReferralRequests = user.acceptingReferralRequests ?? user.availableForReferrals ?? true;

  useEffect(() => {
    const fetchStatus = async () => {
      try {
        const data = await getConnectionStatus(user.id);
        setConnectionStatus(data.status);
      } catch (error) {
        console.error("Failed to fetch connection status:", error);
      }
    };

    fetchStatus();
  }, [user.id]);

  const handleConnect = async () => {
    if (isConnecting) return;

    setIsConnecting(true);
    try {
      if (connectionStatus === "none") {
        // Send connection request
        await sendConnectionRequest(user.id, "career_guidance");
        setConnectionStatus("pending");
        toast({
          title: "Connection request sent",
          description: "The user will be notified of your request.",
        });
      } else if (connectionStatus === "pending") {
        // Cancel connection request
        await cancelConnectionRequest(user.id);
        setConnectionStatus("none");
        toast({
          title: "Connection request cancelled",
          description: "The request has been cancelled.",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: error?.message || "Failed to process connection request",
        variant: "destructive",
      });
    } finally {
      setIsConnecting(false);
    }
  };

  const getButtonText = () => {
    if (isConnecting) return connectionStatus === "pending" ? "Cancelling..." : "Connecting...";
    switch (connectionStatus) {
      case "pending": return "Requested";
      case "accepted": return "Connected";
      default: return "Connect";
    }
  };

  const isButtonDisabled = () => {
    return connectionStatus === "accepted" || isConnecting;
  };

  return (
    <Card className={cn("transition-shadow hover:shadow-md", className)}>
      <CardContent className={compact ? "p-4" : "p-5"}>
        <div className="flex items-start gap-4">
          {renderAvatar(user.avatar, displayName, "h-11 w-11")}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-foreground truncate">{displayName}</span>
              {aiBadgeRank && aiBadgeRank <= 3 && (
                <Badge variant="secondary" className="gap-1 border-primary/20 bg-primary/10 text-primary">
                  <Sparkles className="h-3 w-3" />
                  AI Recommended
                </Badge>
              )}
              {user.role === "alumni" && <VerificationBadge status={user.companyVerified} />}
              <ReputationBadge score={user.reputationScore} level={user.reputationLevel} />
            </div>
            <p className="text-sm text-muted-foreground mt-0.5">
              {user.role === "alumni" ? `${user.company} · Class of ${user.passOutYear}` : `Student · Class of ${user.passOutYear}`}
            </p>
            <p className="text-sm text-muted-foreground">{user.domain}</p>
            <div className="mt-2 space-y-1">
              <p className="text-xs text-muted-foreground">Level: {user.reputationLevel || "Beginner"}</p>
              <ReputationProgress score={user.reputationScore} />
            </div>
            {!compact && (
              <>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {user.skills.slice(0, 4).map(skill => (
                    <span key={skill} className="rounded-md bg-secondary px-2 py-0.5 text-xs text-secondary-foreground">
                      {skill}
                    </span>
                  ))}
                </div>
                {user.role === "alumni" && (
                  <div className="mt-2">
                    <AvailabilityIndicator available={acceptingReferralRequests} />
                  </div>
                )}
                {recommendationHint && (
                  <div className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-primary/20 bg-primary/5 px-2 py-1 text-xs font-medium text-primary">
                    <Sparkles className="h-3 w-3" />
                    {recommendationHint}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
        {showActions && (
          <div className="flex gap-2 mt-4 pt-3 border-t">
            <Button size="sm" variant="outline" className="flex-1" onClick={() => navigate(`/profile/${user.id}`)}>
              <Eye className="h-3.5 w-3.5 mr-1.5" /> View
            </Button>
            <Button size="sm" className="flex-1" onClick={handleConnect} disabled={isButtonDisabled()}>
              <UserPlus className="h-3.5 w-3.5 mr-1.5" /> {getButtonText()}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
