import "./globals.css";
import { createClient } from "@/lib/supabase/server";
import { AuthProvider } from "@/lib/supabase/auth-context";

export const metadata = {
  title: "자기명제 일기",
  description: "일기를 쓰고, AI가 자기명제를 추출하여 나를 이해하는 체계를 만들어갑니다.",
};

export default async function RootLayout({ children }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <html lang="ko">
      <body className="min-h-screen">
        <AuthProvider initialUser={user}>{children}</AuthProvider>
      </body>
    </html>
  );
}
