import type { Metadata } from "next";
import { cookies } from "next/headers";

import { AdminLogin } from "@/components/admin/AdminLogin";
import { AdminPage } from "@/components/admin/AdminPage";
import { ADMIN_COOKIE, isAdminSessionValue } from "@/lib/admin-session";

export const metadata: Metadata = {
  robots: { follow: false, index: false },
};

export default async function Page() {
  const cookieStore = await cookies();
  const isAuthed = await isAdminSessionValue(
    cookieStore.get(ADMIN_COOKIE)?.value,
  );

  return isAuthed ? <AdminPage /> : <AdminLogin />;
}
