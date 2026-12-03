import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PlanBlur({ locked, loading = false, label, children }: {
  locked: boolean;
  loading?: boolean;
  label: string;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const chainId = useId().replace(/:/g, "");
  const [flashing, setFlashing] = useState(false);
  const redirectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (redirectTimer.current !== null) clearTimeout(redirectTimer.current);
  }, []);
  if (!locked) return <>{children}</>;
  return (
    <div className="plan-gate relative isolate" data-flashing={flashing}>
      <div inert aria-hidden="true" className="pointer-events-none select-none blur-sm">
        {children}
      </div>
      <div aria-hidden="true" className="plan-gate-decoration pointer-events-none absolute inset-0 z-10 flex items-center justify-center overflow-hidden rounded-2xl border-2">
        <svg className="absolute left-0 h-8 w-full" width="100%" height="32">
          <defs>
            <pattern id={chainId} width="40" height="32" patternUnits="userSpaceOnUse">
              <ellipse cx="20" cy="16" rx="16" ry="8" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M-8 16H8M32 16H48" fill="none" stroke="currentColor" strokeWidth="3" />
            </pattern>
          </defs>
          <rect width="100%" height="32" fill={`url(#${chainId})`} />
        </svg>
        <span className="relative flex size-16 shrink-0 items-center justify-center rounded-full border-2 bg-background">
          <LockKeyhole className="size-7" strokeWidth={1.5} />
        </span>
      </div>
      {!loading && (
        <Button asChild variant="ghost" className="absolute inset-0 z-20 h-full w-full rounded-2xl p-0 hover:bg-transparent">
          <Link to="/billing" aria-label={`View plans to unlock ${label}`} onClick={(event) => {
            event.preventDefault();
            if (redirectTimer.current !== null) return;
            setFlashing(true);
            redirectTimer.current = setTimeout(() => {
              redirectTimer.current = null;
              setFlashing(false);
              void navigate({ to: "/billing" });
            }, 400);
          }} />
        </Button>
      )}
    </div>
  );
}