import { requireAdmin } from "../../../../lib/dash/ctx";
import RoutineUpload from "../../../../components/dashboard/RoutineUpload";

export const metadata = { title: "Class routine" };

export default async function RoutinePage() {
  await requireAdmin();
  return (
    <>
      <div className="page-head">
        <div><h1>Class routine</h1><p>Upload the timetable for every section of a department and semester. Students see only their own section&apos;s classes in the calendar.</p></div>
      </div>
      <RoutineUpload />
    </>
  );
}
