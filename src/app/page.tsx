"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { staffHomePath } from "@/lib/mobile-offline";

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    router.replace(staffHomePath());
  }, [router]);

  return null;
}
