import { JobPackList } from "@/components/practice/job-pack-list";

export default function JobPackPage({ params }: { params: Promise<{ id: string }> }) {
  return params.then((resolved) => <JobPackList packId={resolved.id} />);
}
