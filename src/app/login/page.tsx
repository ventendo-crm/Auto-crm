"use client";

import { Suspense, useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { useAuth } from "@/hooks/use-auth";
import { staffHomePath } from "@/lib/mobile-offline";
import { getClientRoleName, getDefaultRouteForRole, ROLES } from "@/lib/permissions";

function LoginRedirect() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) {
      const role = getClientRoleName(user);
      if (role === ROLES.ADMIN || role === ROLES.MANAGER) {
        router.replace(staffHomePath());
        return;
      }
      router.replace(role ? getDefaultRouteForRole(role) : "/dashboard");
    }
  }, [loading, user, router]);

  if (loading || user) return null;

  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}

export default function LoginPage() {
  return <LoginRedirect />;
}
