import AuthPage from "../../components/auth/AuthPage";
import { signInNotice } from "../../lib/authMessages";

export const metadata = { title: "Sign in · CampusCast" };

export default async function SignInPage({ searchParams }) {
  const notice = signInNotice(await searchParams);
  return (
    <AuthPage
      mode="signin"
      title={<>Sign <em>in</em>.</>}
      sub="Pick up your feed where you left it."
      notice={notice}
    />
  );
}
