import type { UseQueryResult } from "@tanstack/react-query";
import type { ApiDepartureCity } from "@/lib/api/content";

export function DepartureCityQueryNotice({
  query,
  className = "",
}: {
  query: UseQueryResult<ApiDepartureCity[], Error>;
  className?: string;
}) {
  return (
    <div className={className}>
      {query.isPending && (
        <p className="text-sm text-muted-foreground" role="status">
          Loading published departure cities…
        </p>
      )}
      {query.isError && (
        <div className="text-sm text-destructive" role="alert">
          <span>Couldn’t load published departure cities: {query.error.message}</span>{" "}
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
          No published departure cities are available right now.
        </p>
      )}
    </div>
  );
}
