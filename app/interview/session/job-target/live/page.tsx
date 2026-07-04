import { Suspense } from "react";

import { JobTargetInterviewLive } from "@/components/interview/job-target-interview-live";

export default function JobTargetInterviewLivePage() {
  return (
    <Suspense fallback={null}>
      <JobTargetInterviewLive />
    </Suspense>
  );
}
