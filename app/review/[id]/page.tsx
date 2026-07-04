import { ReviewReportView } from "@/components/review/review-report";

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ReviewReportView reviewId={id} />;
}
