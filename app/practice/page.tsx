import { Suspense } from "react";

import { PracticeLibrary } from "@/components/practice/practice-library";
import { LoadingCard } from "@/components/common/loading-card";

export default function PracticePage() {
  return (
    <Suspense fallback={<LoadingCard lines={4} />}>
      <PracticeLibrary />
    </Suspense>
  );
}
