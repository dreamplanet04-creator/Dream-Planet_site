import type { UseQueryResult } from "@tanstack/react-query";
import { useMedia } from "@/lib/api/queries";
import type { Review } from "@/lib/reviews";

export function ReviewQueryNotice({
  query,
  className = "",
  showEmpty = true,
}: {
  query: UseQueryResult<Review[], Error>;
  className?: string;
  showEmpty?: boolean;
}) {
  const media = useMedia();

  return (
    <div className={className}>
      {query.isPending && (
        <p className="text-sm text-muted-foreground" role="status">
          Loading published traveller stories…
        </p>
      )}
      {query.isError && (
        <div className="text-sm text-destructive" role="alert">
          <span>Couldn’t load published traveller stories: {query.error.message}</span>{" "}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => void query.refetch()}
          >
            Retry
          </button>
        </div>
      )}
      {showEmpty && query.isSuccess && query.data.length === 0 && (
        <p className="text-sm text-muted-foreground" role="status">
          No published traveller stories are available right now.
        </p>
      )}
      {media.isError && (
        <div className="text-sm text-destructive" role="alert">
          <span>
            Couldn’t load review photos. Reviews without an available image will show initials.{" "}
            {media.error.message}
          </span>{" "}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => void media.refetch()}
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
