import AuthPage from "../../components/auth/AuthPage";

export const metadata = { title: "Create your account · CampusCast", description: "Join CampusCast with your BMSIT college email: notices, exams, events and more in one feed.", alternates: { canonical: "/signup" } };

export default async function SignUpPage({ searchParams }) {
  const { email } = await searchParams;
  return (
    <AuthPage
      mode="signup"
      title={<>Join the <em>pilot</em>.</>}
      sub={<>Create your CampusCast account with your college email. By signing up you agree to the <a href="/terms">Terms of Use</a> and the <a href="/privacy">Privacy Policy</a>.</>}
      defaultEmail={typeof email === "string" ? email : ""}
    />
  );
}
