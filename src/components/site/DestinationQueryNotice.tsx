import type { UseQueryResult } from "@tanstack/react-query";
import type { ApiDestination } from "@/lib/api/content";
import { useMedia } from "@/lib/api/queries";

export function DestinationQueryNotice({
  query,
  className = "",
}: {
  query: UseQueryResult<ApiDestination[], Error>;
  className?: string;
}) {
  const media = useMedia();

  return (
    <div className={className}>
      {query.isPending && (
        <p className="text-sm text-muted-foreground" role="status">
          Loading published destinations…
        </p>
      )}
      {query.isError && (
        <div className="text-sm text-destructive" role="alert">
          <span>Couldn’t load published destinations: {query.error.message}</span>{" "}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => void query.refetch()}
          >
            Retry
          </button>
        </div>
      )}
      {query.isSuccess && query.data.length === 0 && (
        <p className="text-sm text-muted-foreground" role="status">
          No published destinations are available right now.
        </p>
      )}
      {media.isError && (
        <div className="text-sm text-destructive" role="alert">
          <span>
            Couldn’t load published media. Local image fallbacks are being used where available.{" "}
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
      {media.isSuccess && Object.keys(media.data).length === 0 && (
        <p className="text-sm text-muted-foreground" role="status">
          No published media is available. Local image assets are used where available.
        </p>
      )}
    </div>
  );
}
