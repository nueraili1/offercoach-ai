import type { ReviewIssue, ReviewReport } from "@/types";

export interface ReviewActionPlanItem {
  id: string;
  issue: ReviewIssue;
  suggestedAnswer?: ReviewReport["suggestedAnswers"][number];
  nextFocus?: string;
}

function toStableId(issue: ReviewIssue, index: number): string {
  const base = issue.title.trim() || `issue-${index + 1}`;
  return `${base}-${index + 1}`;
}

export function buildReviewActionPlan(report: ReviewReport): ReviewActionPlanItem[] {
  return report.issues.map((issue, index) => ({
    id: toStableId(issue, index),
    issue,
    suggestedAnswer: report.suggestedAnswers[index],
    nextFocus: report.nextFocus[index] ?? report.nextFocus[0],
  }));
}
