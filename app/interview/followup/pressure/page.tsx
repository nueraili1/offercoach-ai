import { Suspense } from "react";

import { JobTargetPressure } from "@/components/interview/job-target-pressure";

export default function JobTargetPressurePage() {
  return (
    <Suspense>
      <JobTargetPressure />
    </Suspense>
  );
}
