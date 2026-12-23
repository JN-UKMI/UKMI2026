import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { canAccessArticleEditor } from "@/lib/admin-roles";

export const dynamic = "force-dynamic";

export default async function AdminArticleEditLayout({
  children,
}: {
  children: ReactNode;
}) {
  const admin = await requireAdmin();
  if (!admin || !canAccessArticleEditor(admin.roles)) {
    redirect("/403");
  }

  return <>{children}</>;
}
