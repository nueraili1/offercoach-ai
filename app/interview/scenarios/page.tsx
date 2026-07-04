import { Suspense } from "react";

import { ScenarioPicker } from "@/components/interview/scenario-picker";

export default function InterviewScenarioPage() {
  return (
    <Suspense fallback={null}>
      <ScenarioPicker />
    </Suspense>
  );
}
