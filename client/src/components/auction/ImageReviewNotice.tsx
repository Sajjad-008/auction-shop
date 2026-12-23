import { summarizeImageStatuses } from "../../utils/imageNotice";
import type { ImageReviewStatus } from "../../types";

export default function ImageReviewNotice({
  statuses,
}: {
  statuses: ImageReviewStatus[];
}) {
  const text = summarizeImageStatuses(statuses);
  if (!text) return null;
  return (
    <p
      role="status"
      className="rounded-xl bg-primary-soft px-4 py-3 text-sm font-medium text-primary"
    >
      {text}
    </p>
  );
}
