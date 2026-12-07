import SectionPicker from "./SectionPicker";

// Shown at the top of the dashboard after sign-in until the student has picked a section.
export default function SectionBanner() {
  return (
    <section className="banner" aria-label="Choose your section" style={{ marginBottom: 16 }}>
      <h2>Which section are you in?</h2>
      <p className="audience">Your class timetable for today appears on the Calendar once you choose your section.</p>
      <SectionPicker current="" />
    </section>
  );
}
