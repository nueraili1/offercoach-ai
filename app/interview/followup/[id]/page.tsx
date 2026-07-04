import { FollowupTrainer } from "@/components/interview/followup-trainer";

export default async function FollowupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <FollowupTrainer sessionId={id} />;
}
