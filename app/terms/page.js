import Link from "next/link";
import LegalPage from "../../components/legal/LegalPage";

export const metadata = { title: "Terms of Use · CampusCast", description: "The rules for using CampusCast.", alternates: { canonical: "/terms" } };

export default function Terms() {
  return (
    <LegalPage title="Terms of Use" updated="7 December 2026">
      <p>
        These terms explain the rules for using CampusCast. By creating an account or using CampusCast, you agree to them.
        Please also read our <Link href="/privacy">Privacy Policy</Link>, which explains what information we keep and why.
      </p>

      <h2>1. What CampusCast is</h2>
      <p>
        CampusCast is a campus platform for students and staff of BMS Institute of Technology and Management. It brings
        together notices, department circulars, examinations, workshops, hackathons, cultural events, research and internship
        posts, class routines, notes and previous papers, CampusXchange, lost and found, mentorship, Connect and messages.
      </p>

      <h2>2. Who can use it</h2>
      <ul>
        <li>You must sign up with your college email and pass student ID verification before you can use the dashboard.</li>
        <li>Use one account, in your own name. Do not share your account or sign in as someone else.</li>
        <li>Keep your password safe. You are responsible for what happens on your account.</li>
        <li>The details you give, such as your name, branch, year and section, must be true.</li>
      </ul>

      <h2>3. Your content</h2>
      <ul>
        <li>You keep ownership of what you post, such as notes, listings, lost and found posts, messages and profile details.</li>
        <li>You allow CampusCast to store your content and show it to the people allowed to see it, as described in the Privacy Policy.</li>
        <li>Only post content you have the right to share. Do not upload answer scripts, marks, or pages that show someone else&apos;s name, USN or other personal details.</li>
        <li>You can delete your own posts. Removing a post also removes its photo or file where the app allows it.</li>
      </ul>

      <h2>4. Rules for everyone</h2>
      <p>You must not:</p>
      <ul>
        <li>harass, threaten, bully or insult anyone, or post hateful or sexual content;</li>
        <li>impersonate a person, a department, a club or the college;</li>
        <li>post false lost or found items, fake listings, scams or spam;</li>
        <li>share exam questions or answers in a way that breaks college rules;</li>
        <li>upload viruses or harmful files, or try to break, overload or get around the security of CampusCast;</li>
        <li>copy other people&apos;s information out of CampusCast, or use it to contact people for advertising;</li>
        <li>use CampusCast for anything against the law or against college rules.</li>
      </ul>

      <h2>5. Official notices and AI-read details</h2>
      <ul>
        <li>Notices, circulars, exam timetables and class routines are posted by college staff, departments, clubs and admins. CampusCast shows them, but the original notice from the college is what counts.</li>
        <li>Some details, such as dates on a poster or a timetable in a PDF, are read by an AI service to save typing. A person checks and publishes them, but mistakes can happen. Always check the original file before an exam or a deadline.</li>
      </ul>

      <h2>6. CampusXchange and lost and found</h2>
      <ul>
        <li>Buying, selling and returning items happen between students. CampusCast is not part of the deal and does not handle payments.</li>
        <li>Meet in a public place on campus, check items before paying, and never share bank details or passwords in messages.</li>
        <li>Lost and found posts must be real, with a real photo of the item.</li>
      </ul>

      <h2>7. Messages, Connect and mentorship</h2>
      <ul>
        <li>Be respectful in messages. You can block anyone, and you can report a message or a person.</li>
        <li>Mentors are fellow students sharing their experience. Their advice is not professional, academic or career advice from the college.</li>
      </ul>

      <h2>8. Reports and moderation</h2>
      <ul>
        <li>Anyone can report a post, a message or a person. CampusCast admins review reports.</li>
        <li>Admins may remove content, end a mentorship, or suspend an account that breaks these terms. Moderation decisions are recorded in an audit log.</li>
      </ul>

      <h2>9. Changes and availability</h2>
      <ul>
        <li>CampusCast is provided as it is. We try to keep it running and correct, but it may sometimes be unavailable or contain mistakes.</li>
        <li>We may add, change or remove features at any time.</li>
      </ul>

      <h2>10. Ending your use</h2>
      <ul>
        <li>You can stop using CampusCast at any time. To have your account removed, ask a CampusCast admin.</li>
        <li>We may suspend or close an account that breaks these terms or college rules.</li>
      </ul>

      <h2>11. Responsibility</h2>
      <p>
        To the extent the law allows, CampusCast and the people who run it are not responsible for losses caused by content
        posted by users, by deals between students, or by mistakes in notices. Nothing in these terms limits rights you have
        under Indian law that cannot be limited.
      </p>

      <h2>12. Changes to these terms</h2>
      <p>
        We may update these terms. When we do, we change the date at the top of this page. If you keep using CampusCast after
        a change, the new terms apply to you.
      </p>

      <h2>13. Questions</h2>
      <p>
        If you have a question about these terms, contact a CampusCast admin. To raise a problem with a post, a message or a
        person, use the Report button next to it.
      </p>
    </LegalPage>
  );
}
