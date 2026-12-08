import Link from "next/link";
import LegalPage from "../../components/legal/LegalPage";

export const metadata = { title: "Privacy Policy · CampusCast", description: "What CampusCast keeps about you, who can see it, and your choices.", alternates: { canonical: "/privacy" } };

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy" updated="8 December 2026">
      <p>
        This policy explains what information CampusCast keeps about you, why, who can see it, and what you can do about it.
        It goes together with our <Link href="/terms">Terms of Use</Link>.
      </p>

      <h2>In short</h2>
      <ul>
        <li>Only verified students and staff of the college can use the dashboard.</li>
        <li>Your ID card photo is used only to verify you, and only admins can see it.</li>
        <li>Your USN is shown only to admins and to the organisers of workshops you register for.</li>
        <li>We do not sell your information and we do not show advertising.</li>
      </ul>

      <h2>1. What we collect</h2>
      <ul>
        <li><b>Account:</b> your college email and your password. Passwords are stored by our sign-in service in a protected form; we never see them.</li>
        <li><b>Verification:</b> your full name, branch, year, section, and a photo of your student ID card. For college emails, your USN and batch are read from the email address.</li>
        <li><b>Profile:</b> anything you add, such as a profile photo, bio, skills, interests, and links like LinkedIn or GitHub.</li>
        <li><b>What you post:</b> notes and papers, CampusXchange listings and photos, lost and found posts and photos, Connect posts, mentorship requests and ratings, reports, and messages.</li>
        <li><b>Activity in the app:</b> which notices you have read or saved, events and workshops you signed up for, reminders you set, people you blocked, and your notification settings.</li>
        <li><b>Device alerts:</b> if you turn on browser alerts, the technical address your browser gives us to send them.</li>
        <li><b>Technical logs:</b> our hosting providers keep standard logs, such as IP addresses and times of requests, to run and protect the service.</li>
      </ul>

      <h2>2. How we use it</h2>
      <ul>
        <li>to verify that you are a student or staff member of the college;</li>
        <li>to show you the notices, exams, classes and events that apply to your department, year and section;</li>
        <li>to run features you use, such as messages, mentorship, CampusXchange and lost and found;</li>
        <li>to send you notifications and emails you have not turned off;</li>
        <li>to review reports, remove harmful content, and keep CampusCast safe.</li>
      </ul>

      <h2>3. Who can see what</h2>
      <ul>
        <li><b>Other verified students</b> can see your name and the posts you share, such as listings, lost and found posts and Connect posts. People you have blocked cannot see your posts.</li>
        <li><b>Your Connect profile</b>, if you make one, can be seen by other verified users, including any college email and links it shows.</li>
        <li><b>Workshop organisers</b> can see the name, college email, USN, branch and year of people who register for their workshop.</li>
        <li><b>Messages</b> are visible only to the two people in the conversation. A message can be seen by admins only if someone reports it.</li>
        <li><b>Your ID card photo</b> is visible only to admins who check verifications.</li>
        <li><b>Photos and files</b> are kept in private storage and opened through short-lived links, only by people allowed to see the post.</li>
        <li><b>Class routines</b> show each student only their own department and section.</li>
        <li><b>Admins</b> can see what they need to manage the platform, review reports and verify accounts. Their decisions are recorded in an audit log.</li>
      </ul>

      <h2>4. Services we use</h2>
      <p>CampusCast uses a small number of outside services to run:</p>
      <ul>
        <li><b>Supabase</b> stores the database, sign-in, and uploaded files.</li>
        <li><b>Vercel</b> hosts the website.</li>
        <li><b>An email provider</b> sends sign-in and notification emails.</li>
        <li><b>AI services</b> (Google Gemini, Groq and OpenRouter) read some uploaded documents, see the next section.</li>
        <li><b>Google Analytics</b> counts visits to our public pages (home, sign in, sign up, terms and this page), using cookies. It is not used inside the dashboard.</li>
        <li><b>Browser push services</b> deliver alerts if you turn them on.</li>
      </ul>

      <h2>5. AI reading of documents</h2>
      <p>
        To save typing, CampusCast can send some uploaded files to an AI service to read details from them. This is used for
        exam notices, department circulars, event, workshop and hackathon posters, research and internship posts, question
        papers, and, if you choose it, a resume used to fill your Connect profile. The AI reads only the file you upload. A
        person checks the details before they are published. Please do not upload documents that contain personal details
        that are not needed.
      </p>

      <h2>6. Emails and notifications</h2>
      <p>
        You can choose which notifications and emails you receive on the Notifications settings page. Urgent notices from the
        college may still appear in the app.
      </p>

      <h2>7. How long we keep it</h2>
      <ul>
        <li>Your account and profile are kept while your account exists.</li>
        <li>The original files of exam notices are deleted a set number of days after the exams end (20 days unless the college sets a different period). The timetable details stay.</li>
        <li>CampusXchange listings expire after 30 days.</li>
        <li>Posts, messages and files you delete are removed. Our providers may keep backups for a short time before they are replaced.</li>
      </ul>

      <h2>8. Your choices</h2>
      <ul>
        <li>You can view and change your profile details at any time.</li>
        <li>You can delete your own posts, block people, and change your notification settings.</li>
        <li>You can ask a CampusCast admin for a copy of your information, to correct it, or to delete your account.</li>
        <li>Indian data protection law, including the Digital Personal Data Protection Act, 2023, may give you further rights.</li>
      </ul>

      <h2>9. Security</h2>
      <p>
        Access to information is controlled in the database itself, so each person can read only what they are allowed to.
        Files are kept private, and sign-in uses your college email. No system is completely secure, so please use a strong
        password and tell an admin if you see something wrong.
      </p>

      <h2>10. Changes to this policy</h2>
      <p>
        We may update this policy. When we do, we change the date at the top of this page.
      </p>

      <h2>11. Contact</h2>
      <p>
        For questions about your information, or to ask for a copy or deletion, contact a CampusCast admin.
      </p>
    </LegalPage>
  );
}
