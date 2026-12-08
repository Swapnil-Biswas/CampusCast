import AuthPage from "../../components/auth/AuthPage";

export const metadata = { title: "Create your account · CampusCast", description: "Join CampusCast with your BMSIT college email: notices, exams, events and more in one feed.", alternates: { canonical: "/signup" } };

export default async function SignUpPage({ searchParams }) {
  const { email } = await searchParams;
  return (
    <AuthPage
      mode="signup"
      title={<>Join <em>CampusCast</em>.</>}
      sub={<>One page, about a minute: your details, a photo of your student ID card, and the code we email you. By signing up you agree to the <a href="/terms">Terms of Use</a> and the <a href="/privacy">Privacy Policy</a>.</>}
      defaultEmail={typeof email === "string" ? email : ""}
    />
  );
}
