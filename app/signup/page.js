import AuthPage from "../../components/auth/AuthPage";
import SignUpForm from "../../components/auth/SignUpForm";

export const metadata = { title: "Create your account · CampusCast", description: "Join CampusCast with your BMSIT college email: notices, exams, events and more in one feed.", alternates: { canonical: "/signup" } };

// /signup for students, /signup?as=faculty opens the faculty form. The form itself switches between the two.
export default async function SignUpPage({ searchParams }) {
  const { email, as } = await searchParams;
  return (
    <AuthPage
      mode="signup"
      title={<>Join <em>CampusCast</em>.</>}
      sub={<>One page, about a minute: your details, a photo of your ID card, and the code we email you. By signing up you agree to the <a href="/terms">Terms of Use</a> and the <a href="/privacy">Privacy Policy</a>.</>}
    >
      <SignUpForm defaultEmail={typeof email === "string" ? email : ""} defaultKind={as === "faculty" ? "faculty" : "student"} />
    </AuthPage>
  );
}
